import type {
  CreateMatchEventInput,
  CreateMatchSignatureInput,
  FinishMatchInput,
} from '@street-fut/shared';

export type OfflineActionStatus = 'PENDING' | 'CONFLICT';

interface OfflineActionBase {
  id: string;
  matchId: string;
  createdAt: number;
  attempts: number;
  status: OfflineActionStatus;
  lastError: string | null;
}

export interface OfflineRecordEventAction extends OfflineActionBase {
  type: 'RECORD_EVENT';
  clientEventId: string;
  payload: CreateMatchEventInput;
}

export interface OfflineVoidEventAction extends OfflineActionBase {
  type: 'VOID_EVENT';
  eventId: string;
  reason?: string;
}

export interface OfflineStartMatchAction extends OfflineActionBase {
  type: 'START_MATCH';
}

export interface OfflineFinishMatchAction extends OfflineActionBase {
  type: 'FINISH_MATCH';
  payload: FinishMatchInput;
}

export interface OfflineRecordSignatureAction extends OfflineActionBase {
  type: 'RECORD_SIGNATURE';
  payload: CreateMatchSignatureInput;
}

export type OfflineMatchAction =
  | OfflineRecordEventAction
  | OfflineVoidEventAction
  | OfflineStartMatchAction
  | OfflineFinishMatchAction
  | OfflineRecordSignatureAction;

export type NewOfflineMatchAction =
  | {
      type: 'RECORD_EVENT';
      matchId: string;
      clientEventId: string;
      payload: CreateMatchEventInput;
    }
  | {
      type: 'VOID_EVENT';
      matchId: string;
      eventId: string;
      reason?: string;
    }
  | {
      type: 'START_MATCH';
      matchId: string;
    }
  | {
      type: 'FINISH_MATCH';
      matchId: string;
      payload: FinishMatchInput;
    }
  | {
      type: 'RECORD_SIGNATURE';
      matchId: string;
      payload: CreateMatchSignatureInput;
    };

export interface QueueExecutionResult {
  outcome: 'synced' | 'retryable_error' | 'permanent_error';
  message?: string;
}

export interface FlushQueueSummary {
  syncedCount: number;
  conflictCount: number;
  remainingCount: number;
  stoppedOnRetryableError: boolean;
}

export interface OfflineActionStorage {
  getAllByMatch(matchId: string): Promise<OfflineMatchAction[]>;
  put(action: OfflineMatchAction): Promise<void>;
  delete(id: string): Promise<void>;
  clearByMatch(matchId: string): Promise<void>;
}

const DB_NAME = 'street-fut-offline-v1';
const STORE_NAME = 'match_actions';
const MATCH_ID_INDEX = 'by_matchId';
const SNAPSHOT_PREFIX = 'street-fut:match-snapshot:';

function generateId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createMemoryActionStorage(): OfflineActionStorage {
  const map = new Map<string, OfflineMatchAction>();
  return {
    async getAllByMatch(matchId: string) {
      return Array.from(map.values())
        .filter((item) => item.matchId === matchId)
        .sort((a, b) => a.createdAt - b.createdAt);
    },
    async put(action: OfflineMatchAction) {
      map.set(action.id, action);
    },
    async delete(id: string) {
      map.delete(id);
    },
    async clearByMatch(matchId: string) {
      for (const [id, item] of map.entries()) {
        if (item.matchId === matchId) {
          map.delete(id);
        }
      }
    },
  };
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex(MATCH_ID_INDEX, 'matchId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open IndexedDB'));
  });
}

function createIndexedDbActionStorage(): OfflineActionStorage {
  return {
    async getAllByMatch(matchId: string) {
      const db = await openOfflineDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const index = tx.objectStore(STORE_NAME).index(MATCH_ID_INDEX);
        const req = index.getAll(matchId);
        req.onsuccess = () => {
          const items = (req.result as OfflineMatchAction[]).sort(
            (a, b) => a.createdAt - b.createdAt,
          );
          resolve(items);
        };
        req.onerror = () =>
          reject(req.error ?? new Error('IndexedDB read failed'));
      });
    },
    async put(action: OfflineMatchAction) {
      const db = await openOfflineDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(action);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('IndexedDB write failed'));
      });
    },
    async delete(id: string) {
      const db = await openOfflineDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('IndexedDB delete failed'));
      });
    },
    async clearByMatch(matchId: string) {
      const items = await this.getAllByMatch(matchId);
      const db = await openOfflineDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of items) {
          store.delete(item.id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('IndexedDB clear failed'));
      });
    },
  };
}

export function createOfflineMatchQueue(
  storage: OfflineActionStorage = typeof indexedDB !== 'undefined'
    ? createIndexedDbActionStorage()
    : createMemoryActionStorage(),
) {
  let monotonicCounter = 0;

  return {
    async listActions(matchId: string): Promise<OfflineMatchAction[]> {
      return storage.getAllByMatch(matchId);
    },

    async enqueue(input: NewOfflineMatchAction): Promise<OfflineMatchAction> {
      const existing = await storage.getAllByMatch(input.matchId);
      if (input.type === 'RECORD_EVENT') {
        const duplicate = existing.find(
          (item) =>
            item.type === 'RECORD_EVENT' &&
            item.clientEventId === input.clientEventId,
        );
        if (duplicate) {
          return duplicate;
        }
      }

      const now = Date.now() * 1000 + monotonicCounter++;
      const action: OfflineMatchAction = {
        ...input,
        id: generateId(),
        createdAt: now,
        attempts: 0,
        status: 'PENDING',
        lastError: null,
      };
      await storage.put(action);
      return action;
    },

    async remove(id: string): Promise<void> {
      await storage.delete(id);
    },

    async clear(matchId: string): Promise<void> {
      await storage.clearByMatch(matchId);
    },

    async flush(
      matchId: string,
      executor: (action: OfflineMatchAction) => Promise<QueueExecutionResult>,
    ): Promise<FlushQueueSummary> {
      const actions = await storage.getAllByMatch(matchId);
      let syncedCount = 0;
      let conflictCount = 0;
      let stoppedOnRetryableError = false;

      for (const action of actions) {
        if (action.status !== 'PENDING') {
          continue;
        }

        const result = await executor(action);
        if (result.outcome === 'synced') {
          await storage.delete(action.id);
          syncedCount += 1;
        } else if (result.outcome === 'permanent_error') {
          await storage.put({
            ...action,
            attempts: action.attempts + 1,
            status: 'CONFLICT',
            lastError: result.message ?? 'Server rejected offline action',
          });
          conflictCount += 1;
        } else {
          await storage.put({
            ...action,
            attempts: action.attempts + 1,
            lastError: result.message ?? 'Network unavailable',
          });
          stoppedOnRetryableError = true;
          break;
        }
      }

      const remaining = await storage.getAllByMatch(matchId);
      return {
        syncedCount,
        conflictCount,
        remainingCount: remaining.filter((item) => item.status === 'PENDING')
          .length,
        stoppedOnRetryableError,
      };
    },
  };
}

export const offlineMatchQueue = createOfflineMatchQueue();

export function saveMatchSnapshot<T>(matchId: string, snapshot: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${SNAPSHOT_PREFIX}${matchId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    // Ignore storage quota errors on restricted devices.
  }
}

export function loadMatchSnapshot<T>(matchId: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

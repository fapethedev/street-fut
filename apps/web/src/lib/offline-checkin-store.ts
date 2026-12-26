import type { CheckinResult, TicketStatus } from '@street-fut/shared';

export interface OfflineManifestTicket {
  id: string;
  ticketCode: string;
  tierName: string;
  holderName: string;
  status: TicketStatus;
  tokenHash: string;
  checkedInAt?: string | null;
}

export interface OfflineCheckinManifest {
  tournamentId: string;
  tournamentName: string;
  publicKeyPem: string;
  issuedAt: string;
  tickets: OfflineManifestTicket[];
}

export interface PendingCheckinScan {
  clientScanId: string;
  tournamentId: string;
  token: string;
  scannedAt: string;
  gateLabel: string | null;
  localResult: CheckinResult;
}

export interface LocalVerificationOutcome {
  result: CheckinResult;
  ticket: OfflineManifestTicket | null;
  tokenHash: string;
}

const DB_NAME = 'street-fut-checkin-v1';
const DB_VERSION = 1;
const MANIFEST_STORE = 'manifests';
const SCANS_STORE = 'pending_scans';

const memoryManifests = new Map<string, OfflineCheckinManifest>();
const memoryScans = new Map<string, PendingCheckinScan>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MANIFEST_STORE)) {
        db.createObjectStore(MANIFEST_STORE, { keyPath: 'tournamentId' });
      }
      if (!db.objectStoreNames.contains(SCANS_STORE)) {
        const store = db.createObjectStore(SCANS_STORE, {
          keyPath: 'clientScanId',
        });
        store.createIndex('by_tournament', 'tournamentId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function pemToSpkiBytes(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const raw = atob(cleaned);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    view[i] = raw.charCodeAt(i);
  }
  return buffer;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function tryVerifyEd25519(
  token: string,
  publicKeyPem: string,
): Promise<boolean | null> {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'SF1') {
    return false;
  }
  try {
    const key = await crypto.subtle.importKey(
      'spki',
      pemToSpkiBytes(publicKeyPem),
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
    const data = new TextEncoder().encode(`SF1.${parts[1]!}`);
    const sig = base64UrlToBytes(parts[2]!);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, data);
  } catch {
    // Browser WebCrypto may lack Ed25519 support; fall back safely to SHA-256 manifest match
    return null;
  }
}

export async function saveManifest(
  manifest: OfflineCheckinManifest,
): Promise<void> {
  memoryManifests.set(manifest.tournamentId, manifest);
  if (!hasIndexedDb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MANIFEST_STORE, 'readwrite');
    tx.objectStore(MANIFEST_STORE).put(manifest);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadManifest(
  tournamentId: string,
): Promise<OfflineCheckinManifest | null> {
  if (!hasIndexedDb()) {
    return memoryManifests.get(tournamentId) ?? null;
  }
  const db = await openDb();
  const result = await new Promise<OfflineCheckinManifest | null>(
    (resolve, reject) => {
      const tx = db.transaction(MANIFEST_STORE, 'readonly');
      const req = tx.objectStore(MANIFEST_STORE).get(tournamentId);
      req.onsuccess = () =>
        resolve((req.result as OfflineCheckinManifest | undefined) ?? null);
      req.onerror = () => reject(req.error);
    },
  );
  db.close();
  return result;
}

export async function listPendingScans(
  tournamentId: string,
): Promise<PendingCheckinScan[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryScans.values())
      .filter((s) => s.tournamentId === tournamentId)
      .sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
  }
  const db = await openDb();
  const items = await new Promise<PendingCheckinScan[]>((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readonly');
    const idx = tx.objectStore(SCANS_STORE).index('by_tournament');
    const req = idx.getAll(tournamentId);
    req.onsuccess = () =>
      resolve((req.result as PendingCheckinScan[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
}

export async function enqueuePendingScan(
  scan: PendingCheckinScan,
): Promise<void> {
  memoryScans.set(scan.clientScanId, scan);
  if (!hasIndexedDb()) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    tx.objectStore(SCANS_STORE).put(scan);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function removePendingScans(ids: string[]): Promise<void> {
  for (const id of ids) memoryScans.delete(id);
  if (!hasIndexedDb() || ids.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    const store = tx.objectStore(SCANS_STORE);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * Verifies a QR token completely offline against the preloaded Ed25519 public key
 * and SHA-256 manifest, updating the local checked-in status immediately on ACCEPTED.
 */
export async function verifyAndMarkOffline(
  manifest: OfflineCheckinManifest,
  token: string,
  scannedAtIso: string,
): Promise<{ outcome: LocalVerificationOutcome; updatedManifest: OfflineCheckinManifest }> {
  const trimmed = token.trim();
  const tokenHash = await sha256Hex(trimmed);
  const edValid = await tryVerifyEd25519(trimmed, manifest.publicKeyPem);

  if (edValid === false) {
    return {
      outcome: { result: 'INVALID_SIGNATURE', ticket: null, tokenHash },
      updatedManifest: manifest,
    };
  }

  const ticketIdx = manifest.tickets.findIndex(
    (t) => t.tokenHash === tokenHash,
  );
  if (ticketIdx === -1) {
    return {
      outcome: {
        result: edValid === true ? 'UNKNOWN_TICKET' : 'INVALID_SIGNATURE',
        ticket: null,
        tokenHash,
      },
      updatedManifest: manifest,
    };
  }

  const ticket = manifest.tickets[ticketIdx]!;
  if (ticket.status === 'REVOKED') {
    return {
      outcome: { result: 'REVOKED', ticket, tokenHash },
      updatedManifest: manifest,
    };
  }
  if (ticket.status === 'CHECKED_IN') {
    return {
      outcome: { result: 'ALREADY_CHECKED_IN', ticket, tokenHash },
      updatedManifest: manifest,
    };
  }

  const updatedTicket: OfflineManifestTicket = {
    ...ticket,
    status: 'CHECKED_IN',
    checkedInAt: scannedAtIso,
  };
  const nextTickets = [...manifest.tickets];
  nextTickets[ticketIdx] = updatedTicket;
  const updatedManifest: OfflineCheckinManifest = {
    ...manifest,
    tickets: nextTickets,
  };
  await saveManifest(updatedManifest);

  return {
    outcome: { result: 'ACCEPTED', ticket: updatedTicket, tokenHash },
    updatedManifest,
  };
}

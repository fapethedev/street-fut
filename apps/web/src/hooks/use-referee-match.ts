'use client';

import type {
  AppLocale,
  CreateMatchEventInput,
  FinishMatchInput,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { createBrowserApiClient } from '@/lib/api-client';
import {
  loadMatchSnapshot,
  offlineMatchQueue,
  saveMatchSnapshot,
  type OfflineMatchAction,
  type QueueExecutionResult,
} from '@/lib/offline-match-queue';
import {
  applyOptimisticEvent,
  applyOptimisticVoidEvent,
  isLikelyNetworkError,
  type DocumentRecord,
  type MatchDetail,
} from '@/lib/referee-optimistic';

export type SseConnectionState = 'connected' | 'reconnecting' | 'offline';

interface MutationFeedback {
  kind: 'offline_saved' | 'synced' | 'error';
  count?: number;
  detail?: string;
}

function extractApiErrorMessage(error: unknown, status?: number): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
    if (Array.isArray(msg) && msg.length > 0) {
      return String(msg[0]);
    }
  }
  return status ? `HTTP ${status}` : 'Unknown error';
}

export function useRefereeMatch(
  matchId: string,
  locale: AppLocale,
  initialMatch: MatchDetail | null,
) {
  const queryClient = useQueryClient();
  const isOnline = useNetworkStatus();
  const api = useMemo(() => createBrowserApiClient(locale), [locale]);

  const [sseState, setSseState] = useState<SseConnectionState>('reconnecting');
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [feedback, setFeedback] = useState<MutationFeedback | null>(null);

  const matchQueryKey = useMemo(() => ['match', matchId] as const, [matchId]);
  const docsQueryKey = useMemo(
    () => ['match-documents', matchId] as const,
    [matchId],
  );
  const queueQueryKey = useMemo(
    () => ['offline-match-queue', matchId] as const,
    [matchId],
  );

  const pendingActionsQuery = useQuery<OfflineMatchAction[]>({
    queryKey: queueQueryKey,
    networkMode: 'always',
    queryFn: () => offlineMatchQueue.listActions(matchId),
  });

  const pendingActions = useMemo(
    () => pendingActionsQuery.data ?? [],
    [pendingActionsQuery.data],
  );

  const refreshPendingActions = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queueQueryKey });
  }, [queryClient, queueQueryKey]);

  // Match detail query (offlineFirst + localStorage snapshot fallback)
  const matchQuery = useQuery<MatchDetail>({
    queryKey: matchQueryKey,
    networkMode: 'offlineFirst',
    initialData: () => initialMatch ?? loadMatchSnapshot<MatchDetail>(matchId) ?? undefined,
    queryFn: async () => {
      try {
        const { data, error, response } = await api.GET('/api/matches/{id}', {
          params: { path: { id: matchId } },
        });
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(error, response.status));
        }
        saveMatchSnapshot(matchId, data);
        return data;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          const cached = loadMatchSnapshot<MatchDetail>(matchId);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
  });

  // Match PDF documents query (polls every 2s while a document is PENDING)
  const documentsQuery = useQuery<DocumentRecord[]>({
    queryKey: docsQueryKey,
    enabled: isOnline,
    queryFn: async () => {
      const { data, response } = await api.GET('/api/documents', {
        params: {
          query: {
            matchId,
            type: 'MATCH_SHEET',
          },
        },
      });
      if (!response.ok || !data) {
        return [];
      }
      return data;
    },
    refetchInterval: (query) => {
      const list = query.state.data;
      if (list?.some((doc) => doc.status === 'PENDING')) {
        return 2_000;
      }
      return false;
    },
  });

  // Execute one queued offline action against NestJS API
  const executeQueuedAction = useCallback(
    async (action: OfflineMatchAction): Promise<QueueExecutionResult> => {
      try {
        if (action.type === 'START_MATCH') {
          const { error, response } = await api.POST('/api/matches/{id}/start', {
            params: { path: { id: action.matchId } },
          });
          if (response.ok) return { outcome: 'synced' };
          if (response.status >= 500) {
            return {
              outcome: 'retryable_error',
              message: extractApiErrorMessage(error, response.status),
            };
          }
          return {
            outcome: 'permanent_error',
            message: extractApiErrorMessage(error, response.status),
          };
        }

        if (action.type === 'RECORD_EVENT') {
          const { error, response } = await api.POST(
            '/api/matches/{id}/events',
            {
              params: { path: { id: action.matchId } },
              body: action.payload,
            },
          );
          if (response.ok) return { outcome: 'synced' };
          if (response.status >= 500) {
            return {
              outcome: 'retryable_error',
              message: extractApiErrorMessage(error, response.status),
            };
          }
          return {
            outcome: 'permanent_error',
            message: extractApiErrorMessage(error, response.status),
          };
        }

        if (action.type === 'VOID_EVENT') {
          const { error, response } = await api.DELETE(
            '/api/matches/{id}/events/{eventId}',
            {
              params: {
                path: { id: action.matchId, eventId: action.eventId },
                query: action.reason ? { reason: action.reason } : undefined,
              },
            },
          );
          if (response.ok) return { outcome: 'synced' };
          if (response.status >= 500) {
            return {
              outcome: 'retryable_error',
              message: extractApiErrorMessage(error, response.status),
            };
          }
          return {
            outcome: 'permanent_error',
            message: extractApiErrorMessage(error, response.status),
          };
        }

        if (action.type === 'RECORD_SIGNATURE') {
          const { error, response } = await api.POST(
            '/api/matches/{id}/signatures',
            {
              params: { path: { id: action.matchId } },
              body: action.payload,
            },
          );
          if (response.ok) return { outcome: 'synced' };
          if (response.status >= 500) {
            return {
              outcome: 'retryable_error',
              message: extractApiErrorMessage(error, response.status),
            };
          }
          return {
            outcome: 'permanent_error',
            message: extractApiErrorMessage(error, response.status),
          };
        }

        const { error, response } = await api.POST('/api/matches/{id}/finish', {
          params: { path: { id: action.matchId } },
          body: action.payload,
        });
        if (response.ok) return { outcome: 'synced' };
        if (response.status >= 500) {
          return {
            outcome: 'retryable_error',
            message: extractApiErrorMessage(error, response.status),
          };
        }
        return {
          outcome: 'permanent_error',
          message: extractApiErrorMessage(error, response.status),
        };
      } catch (err) {
        return {
          outcome: 'retryable_error',
          message: err instanceof Error ? err.message : 'Network error',
        };
      }
    },
    [api],
  );

  // Flush FIFO queue on reconnect or manual sync
  const syncPendingQueue = useCallback(async () => {
    if (
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      syncingRef.current
    ) {
      return;
    }
    const current = await offlineMatchQueue.listActions(matchId);
    const hasPending = current.some((item) => item.status === 'PENDING');
    if (!hasPending) {
      return;
    }

    syncingRef.current = true;
    setIsSyncing(true);
    try {
      const summary = await offlineMatchQueue.flush(
        matchId,
        executeQueuedAction,
      );
      await refreshPendingActions();
      if (summary.syncedCount > 0) {
        setFeedback({ kind: 'synced', count: summary.syncedCount });
        await queryClient.invalidateQueries({ queryKey: matchQueryKey });
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [
    executeQueuedAction,
    matchId,
    matchQueryKey,
    queryClient,
    refreshPendingActions,
  ]);

  // Flush FIFO queue automatically on browser reconnect event
  useEffect(() => {
    const handleOnline = () => {
      void syncPendingQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [syncPendingQueue]);

  // Real-time SSE subscription (reconciles TanStack Query cache live)
  useEffect(() => {
    if (!isOnline || typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource(`/api/realtime/matches/${matchId}`);

    const handleConnected = () => {
      setSseState('connected');
    };

    const handleMatchChange = () => {
      setSseState('connected');
      void queryClient.invalidateQueries({ queryKey: matchQueryKey });
    };

    const handleDocumentReady = () => {
      setSseState('connected');
      void queryClient.invalidateQueries({ queryKey: docsQueryKey });
    };

    const handleSignatureChange = () => {
      setSseState('connected');
      void queryClient.invalidateQueries({
        queryKey: ['match-signatures', matchId],
      });
    };

    source.addEventListener('connected', handleConnected);
    source.addEventListener('heartbeat', handleConnected);
    source.addEventListener('match.started', handleMatchChange);
    source.addEventListener('match.event_recorded', handleMatchChange);
    source.addEventListener('match.event_voided', handleMatchChange);
    source.addEventListener('match.finished', handleMatchChange);
    source.addEventListener('match.disputed', handleMatchChange);
    source.addEventListener('match.corrected', handleMatchChange);
    source.addEventListener('match.signature_recorded', handleSignatureChange);
    source.addEventListener('document.ready', handleDocumentReady);

    source.onerror = () => {
      setSseState('reconnecting');
    };

    return () => {
      source.close();
    };
  }, [docsQueryKey, isOnline, matchId, matchQueryKey, queryClient]);

  // Optimistic mutation: record match event (with offline IndexedDB queue)
  const recordEventMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (input: CreateMatchEventInput) => {
      if (!navigator.onLine) {
        await offlineMatchQueue.enqueue({
          type: 'RECORD_EVENT',
          matchId,
          clientEventId: input.clientEventId,
          payload: input,
        });
        await refreshPendingActions();
        return { queuedOffline: true as const };
      }

      try {
        const { data, error, response } = await api.POST(
          '/api/matches/{id}/events',
          {
            params: { path: { id: matchId } },
            body: input,
          },
        );
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(error, response.status));
        }
        return { queuedOffline: false as const, data };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await offlineMatchQueue.enqueue({
            type: 'RECORD_EVENT',
            matchId,
            clientEventId: input.clientEventId,
            payload: input,
          });
          await refreshPendingActions();
          return { queuedOffline: true as const };
        }
        throw err;
      }
    },
    onMutate: async (input) => {
      setFeedback(null);
      await queryClient.cancelQueries({ queryKey: matchQueryKey });
      const previous = queryClient.getQueryData<MatchDetail>(matchQueryKey);
      if (previous) {
        const next = applyOptimisticEvent(previous, input);
        queryClient.setQueryData(matchQueryKey, next);
        saveMatchSnapshot(matchId, next);
      }
      return { previous };
    },
    onSuccess: (result) => {
      if (result.queuedOffline) {
        setFeedback({ kind: 'offline_saved' });
        return;
      }
      queryClient.setQueryData<MatchDetail | undefined>(
        matchQueryKey,
        (current) => {
          if (!current) return current;
          const withoutOptimistic = current.events.filter(
            (ev) => ev.clientEventId !== result.data.event.clientEventId,
          );
          const merged: MatchDetail = {
            ...current,
            ...result.data.match,
            events: [...withoutOptimistic, result.data.event],
          };
          saveMatchSnapshot(matchId, merged);
          return merged;
        },
      );
      void queryClient.invalidateQueries({ queryKey: matchQueryKey });
    },
    onError: (err, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(matchQueryKey, context.previous);
        saveMatchSnapshot(matchId, context.previous);
      }
      setFeedback({
        kind: 'error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    },
  });

  // Optimistic mutation: void active match event
  const voidEventMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (eventId: string) => {
      if (eventId.startsWith('optimistic:')) {
        const clientEventId = eventId.slice('optimistic:'.length);
        const queued = pendingActions.find(
          (item) =>
            item.type === 'RECORD_EVENT' &&
            item.clientEventId === clientEventId,
        );
        if (queued) {
          await offlineMatchQueue.remove(queued.id);
          await refreshPendingActions();
        }
        return { queuedOffline: true as const };
      }

      if (!navigator.onLine) {
        await offlineMatchQueue.enqueue({
          type: 'VOID_EVENT',
          matchId,
          eventId,
        });
        await refreshPendingActions();
        return { queuedOffline: true as const };
      }

      try {
        const { data, error, response } = await api.DELETE(
          '/api/matches/{id}/events/{eventId}',
          {
            params: { path: { id: matchId, eventId } },
          },
        );
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(error, response.status));
        }
        return { queuedOffline: false as const, data };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await offlineMatchQueue.enqueue({
            type: 'VOID_EVENT',
            matchId,
            eventId,
          });
          await refreshPendingActions();
          return { queuedOffline: true as const };
        }
        throw err;
      }
    },
    onMutate: async (eventId) => {
      setFeedback(null);
      await queryClient.cancelQueries({ queryKey: matchQueryKey });
      const previous = queryClient.getQueryData<MatchDetail>(matchQueryKey);
      if (previous) {
        const next = applyOptimisticVoidEvent(previous, eventId);
        queryClient.setQueryData(matchQueryKey, next);
        saveMatchSnapshot(matchId, next);
      }
      return { previous };
    },
    onSuccess: (result) => {
      if (result.queuedOffline) {
        setFeedback({ kind: 'offline_saved' });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: matchQueryKey });
    },
    onError: (err, _eventId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(matchQueryKey, context.previous);
        saveMatchSnapshot(matchId, context.previous);
      }
      setFeedback({
        kind: 'error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    },
  });

  // Start match mutation (SCHEDULED -> LIVE)
  const startMatchMutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      if (!navigator.onLine) {
        await offlineMatchQueue.enqueue({ type: 'START_MATCH', matchId });
        await refreshPendingActions();
        return { queuedOffline: true as const };
      }
      try {
        const { data, error, response } = await api.POST(
          '/api/matches/{id}/start',
          {
            params: { path: { id: matchId } },
          },
        );
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(error, response.status));
        }
        return { queuedOffline: false as const, data };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await offlineMatchQueue.enqueue({ type: 'START_MATCH', matchId });
          await refreshPendingActions();
          return { queuedOffline: true as const };
        }
        throw err;
      }
    },
    onMutate: async () => {
      setFeedback(null);
      await queryClient.cancelQueries({ queryKey: matchQueryKey });
      const previous = queryClient.getQueryData<MatchDetail>(matchQueryKey);
      if (previous) {
        const now = new Date().toISOString();
        const next: MatchDetail = {
          ...previous,
          status: 'LIVE',
          startedAt: previous.startedAt ?? now,
          updatedAt: now,
        };
        queryClient.setQueryData(matchQueryKey, next);
        saveMatchSnapshot(matchId, next);
      }
      return { previous };
    },
    onSuccess: (result) => {
      if (result.queuedOffline) {
        setFeedback({ kind: 'offline_saved' });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: matchQueryKey });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(matchQueryKey, context.previous);
        saveMatchSnapshot(matchId, context.previous);
      }
      setFeedback({
        kind: 'error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    },
  });

  // Finish match mutation (LIVE -> FINISHED)
  const finishMatchMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (payload: FinishMatchInput) => {
      if (!navigator.onLine) {
        await offlineMatchQueue.enqueue({
          type: 'FINISH_MATCH',
          matchId,
          payload,
        });
        await refreshPendingActions();
        return { queuedOffline: true as const };
      }
      try {
        const { data, error, response } = await api.POST(
          '/api/matches/{id}/finish',
          {
            params: { path: { id: matchId } },
            body: payload,
          },
        );
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(error, response.status));
        }
        return { queuedOffline: false as const, data };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await offlineMatchQueue.enqueue({
            type: 'FINISH_MATCH',
            matchId,
            payload,
          });
          await refreshPendingActions();
          return { queuedOffline: true as const };
        }
        throw err;
      }
    },
    onMutate: async (payload) => {
      setFeedback(null);
      await queryClient.cancelQueries({ queryKey: matchQueryKey });
      const previous = queryClient.getQueryData<MatchDetail>(matchQueryKey);
      if (previous) {
        const now = new Date().toISOString();
        const winnerTeamId =
          payload.winnerTeamId ??
          (previous.homeScore > previous.awayScore
            ? previous.homeTeamId
            : previous.awayScore > previous.homeScore
              ? previous.awayTeamId
              : null);
        const next: MatchDetail = {
          ...previous,
          status: 'FINISHED',
          winnerTeamId,
          finishedAt: now,
          updatedAt: now,
        };
        queryClient.setQueryData(matchQueryKey, next);
        saveMatchSnapshot(matchId, next);
      }
      return { previous };
    },
    onSuccess: (result) => {
      if (result.queuedOffline) {
        setFeedback({ kind: 'offline_saved' });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: matchQueryKey });
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(matchQueryKey, context.previous);
        saveMatchSnapshot(matchId, context.previous);
      }
      setFeedback({
        kind: 'error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    },
  });

  // Request official PDF match sheet generation in current locale
  const generatePdfMutation = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST(
        '/api/documents/matches/{matchId}/sheet',
        {
          params: { path: { matchId } },
          body: { locale },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.status));
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: docsQueryKey });
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    },
  });

  const pendingClientEventIds = useMemo(
    () =>
      new Set(
        pendingActions
          .filter(
            (a): a is Extract<OfflineMatchAction, { type: 'RECORD_EVENT' }> =>
              a.type === 'RECORD_EVENT' && a.status === 'PENDING',
          )
          .map((a) => a.clientEventId),
      ),
    [pendingActions],
  );

  const pendingCount = useMemo(
    () => pendingActions.filter((a) => a.status === 'PENDING').length,
    [pendingActions],
  );

  const conflictCount = useMemo(
    () => pendingActions.filter((a) => a.status === 'CONFLICT').length,
    [pendingActions],
  );

  return {
    match: matchQuery.data ?? null,
    isLoading: matchQuery.isLoading,
    isError: matchQuery.isError && !matchQuery.data,
    isOnline,
    sseState: isOnline ? sseState : ('offline' as const),
    pendingCount,
    conflictCount,
    pendingClientEventIds,
    isSyncing,
    feedback,
    clearFeedback: () => setFeedback(null),
    syncPendingQueue,
    recordEvent: (input: CreateMatchEventInput) =>
      recordEventMutation.mutate(input),
    isRecordingEvent: recordEventMutation.isPending,
    voidEvent: (eventId: string) => voidEventMutation.mutate(eventId),
    startMatch: () => startMatchMutation.mutate(),
    isStartingMatch: startMatchMutation.isPending,
    finishMatch: (payload: FinishMatchInput) =>
      finishMatchMutation.mutate(payload),
    isFinishingMatch: finishMatchMutation.isPending,
    documents: documentsQuery.data ?? [],
    generateMatchSheetPdf: () => generatePdfMutation.mutate(),
    isGeneratingPdf: generatePdfMutation.isPending,
  };
}

import {
  Inject,
  Injectable,
  Logger,
  type BeforeApplicationShutdown,
  type MessageEvent,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, type Pool } from 'pg';
import {
  Subject,
  concat,
  filter,
  finalize,
  from,
  interval,
  map,
  merge,
  of,
  takeUntil,
  type Observable,
} from 'rxjs';
import type { AppEnv } from '../../config/env.schema.js';
import { PG_POOL } from '../../database/database.constants.js';
import {
  buildPgClientConfig,
  getDirectDatabaseUrl,
} from '../../database/pg-connection.util.js';
import {
  PG_LIVE_CHANNEL,
  type LiveNotificationPayload,
} from './realtime.types.js';

const HEARTBEAT_INTERVAL_MS = 25_000;
const INITIAL_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 15_000;
const REPLAY_BUFFER_MAX = 250;

interface SequencedNotification {
  seq: number;
  payload: LiveNotificationPayload;
}

@Injectable()
export class RealtimeService
  implements OnModuleInit, BeforeApplicationShutdown, OnApplicationShutdown
{
  private readonly logger = new Logger(RealtimeService.name);
  private readonly events$ = new Subject<SequencedNotification>();
  private readonly shutdown$ = new Subject<void>();
  private readonly replayBuffer: SequencedNotification[] = [];
  private eventSequence = 0;

  private listenerClient: Client | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private shuttingDown = false;
  private listening = false;
  private enabled = false;

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  async onModuleInit(): Promise<void> {
    this.enabled = this.config.get('REALTIME_ENABLED', { infer: true });
    if (!this.enabled) {
      this.logger.warn(
        'PostgreSQL LISTEN/NOTIFY realtime listener disabled via REALTIME_ENABLED=false',
      );
      return;
    }

    await this.connectListener();
  }

  beforeApplicationShutdown(): void {
    this.shuttingDown = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (!this.shutdown$.closed) {
      this.shutdown$.next();
      this.shutdown$.complete();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.shuttingDown = true;
    this.listening = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const client = this.listenerClient;
    this.listenerClient = null;
    if (client) {
      try {
        await client.end();
      } catch (error) {
        this.logger.warn('Error while closing PostgreSQL LISTEN client', error);
      }
    }
  }

  isListening(): boolean {
    return this.listening;
  }

  async publish(payload: LiveNotificationPayload): Promise<void> {
    if (!this.enabled) {
      this.emitSequenced(payload);
      return;
    }

    try {
      await this.pool.query('SELECT pg_notify($1, $2)', [
        PG_LIVE_CHANNEL,
        JSON.stringify(payload),
      ]);
    } catch (error) {
      this.logger.warn('Failed to publish PostgreSQL NOTIFY payload', {
        type: payload.type,
        matchId: payload.matchId,
        error: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  streamForMatch(
    matchId: string,
    lastEventId?: string,
  ): Observable<MessageEvent> {
    const initial$ = of<MessageEvent>({
      id: String(this.eventSequence),
      type: 'connected',
      data: {
        type: 'connected',
        matchId,
        timestamp: new Date().toISOString(),
      },
    });

    const replayEvents = this.collectReplayEvents(
      lastEventId,
      (item) => item.payload.matchId === matchId,
    );
    const replay$ = from<MessageEvent[]>(
      replayEvents.map((item) => ({
        id: String(item.seq),
        type: item.payload.type,
        data: item.payload,
      })),
    );

    const updates$ = this.events$.pipe(
      filter((item) => item.payload.matchId === matchId),
      map<SequencedNotification, MessageEvent>((item) => ({
        id: String(item.seq),
        type: item.payload.type,
        data: item.payload,
      })),
    );

    const heartbeat$ = interval(HEARTBEAT_INTERVAL_MS).pipe(
      map<number, MessageEvent>(() => ({
        type: 'heartbeat',
        data: {
          type: 'heartbeat',
          matchId,
          timestamp: new Date().toISOString(),
        },
      })),
    );

    return concat(initial$, replay$, merge(updates$, heartbeat$)).pipe(
      takeUntil(this.shutdown$),
      finalize(() => {
        this.logger.debug(`Closed SSE stream for match ${matchId}`);
      }),
    );
  }

  streamForTournament(
    tournamentId: string,
    lastEventId?: string,
  ): Observable<MessageEvent> {
    const initial$ = of<MessageEvent>({
      id: String(this.eventSequence),
      type: 'connected',
      data: {
        type: 'connected',
        tournamentId,
        timestamp: new Date().toISOString(),
      },
    });

    const replayEvents = this.collectReplayEvents(
      lastEventId,
      (item) => item.payload.tournamentId === tournamentId,
    );
    const replay$ = from<MessageEvent[]>(
      replayEvents.map((item) => ({
        id: String(item.seq),
        type: item.payload.type,
        data: item.payload,
      })),
    );

    const updates$ = this.events$.pipe(
      filter((item) => item.payload.tournamentId === tournamentId),
      map<SequencedNotification, MessageEvent>((item) => ({
        id: String(item.seq),
        type: item.payload.type,
        data: item.payload,
      })),
    );

    const heartbeat$ = interval(HEARTBEAT_INTERVAL_MS).pipe(
      map<number, MessageEvent>(() => ({
        type: 'heartbeat',
        data: {
          type: 'heartbeat',
          tournamentId,
          timestamp: new Date().toISOString(),
        },
      })),
    );

    return concat(initial$, replay$, merge(updates$, heartbeat$)).pipe(
      takeUntil(this.shutdown$),
      finalize(() => {
        this.logger.debug(`Closed SSE stream for tournament ${tournamentId}`);
      }),
    );
  }

  /** Exposed for unit tests to verify notification parsing without a live socket. */
  handleRawNotification(rawPayload: string | undefined): void {
    if (!rawPayload) {
      return;
    }

    try {
      const parsed = JSON.parse(rawPayload) as Partial<LiveNotificationPayload>;
      if (
        typeof parsed.type === 'string' &&
        typeof parsed.tournamentId === 'string' &&
        typeof parsed.updatedAt === 'string'
      ) {
        this.emitSequenced({
          type: parsed.type,
          tournamentId: parsed.tournamentId,
          matchId: typeof parsed.matchId === 'string' ? parsed.matchId : null,
          status: parsed.status,
          homeScore: parsed.homeScore,
          awayScore: parsed.awayScore,
          eventId: parsed.eventId,
          documentId: parsed.documentId,
          updatedAt: parsed.updatedAt,
        });
      }
    } catch (error) {
      this.logger.warn('Ignoring malformed PostgreSQL NOTIFY payload', error);
    }
  }

  private emitSequenced(payload: LiveNotificationPayload): void {
    const entry: SequencedNotification = {
      seq: ++this.eventSequence,
      payload,
    };
    this.replayBuffer.push(entry);
    if (this.replayBuffer.length > REPLAY_BUFFER_MAX) {
      this.replayBuffer.shift();
    }
    this.events$.next(entry);
  }

  private collectReplayEvents(
    lastEventId: string | undefined,
    predicate: (entry: SequencedNotification) => boolean,
  ): SequencedNotification[] {
    if (!lastEventId) {
      return [];
    }
    const parsedSeq = Number.parseInt(lastEventId, 10);
    if (!Number.isFinite(parsedSeq) || parsedSeq < 0) {
      return [];
    }
    return this.replayBuffer.filter(
      (entry) => entry.seq > parsedSeq && predicate(entry),
    );
  }

  private async connectListener(): Promise<void> {
    if (this.shuttingDown) {
      return;
    }

    const directUrl = getDirectDatabaseUrl({
      DATABASE_URL: this.config.get('DATABASE_URL', { infer: true }),
      DATABASE_DIRECT_URL: this.config.get('DATABASE_DIRECT_URL', {
        infer: true,
      }),
    });
    const client = new Client(
      buildPgClientConfig(directUrl, {
        sslMode: this.config.get('PG_SSL', { infer: true }),
        sslRejectUnauthorized: this.config.get('PG_SSL_REJECT_UNAUTHORIZED', {
          infer: true,
        }),
      }),
    );

    client.on('notification', (message) => {
      if (message.channel === PG_LIVE_CHANNEL) {
        this.handleRawNotification(message.payload);
      }
    });

    client.on('error', (error) => {
      this.listening = false;
      if (!this.shuttingDown) {
        this.logger.warn(
          `PostgreSQL LISTEN client error: ${error.message}. Scheduling reconnect.`,
        );
        this.scheduleReconnect();
      }
    });

    client.on('end', () => {
      this.listening = false;
      if (!this.shuttingDown) {
        this.scheduleReconnect();
      }
    });

    try {
      await client.connect();
      await client.query(`LISTEN ${PG_LIVE_CHANNEL}`);
      this.listenerClient = client;
      this.reconnectAttempts = 0;
      this.listening = true;
      this.logger.log(
        `PostgreSQL LISTEN active on channel "${PG_LIVE_CHANNEL}"`,
      );
    } catch (error) {
      this.listening = false;
      try {
        await client.end();
      } catch {
        // Ignore teardown errors on failed connection attempt.
      }
      this.logger.warn(
        `Unable to open PostgreSQL LISTEN connection: ${error instanceof Error ? error.message : 'unknown'}. Retrying in background.`,
      );
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.shuttingDown || this.reconnectTimer) {
      return;
    }

    const delay = Math.min(
      INITIAL_RECONNECT_DELAY_MS * 2 ** this.reconnectAttempts,
      MAX_RECONNECT_DELAY_MS,
    );
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectListener();
    }, delay);
  }
}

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
  filter,
  finalize,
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
  PG_LIVE_CHANNEL,
  type LiveNotificationPayload,
} from './realtime.types.js';

const HEARTBEAT_INTERVAL_MS = 25_000;
const INITIAL_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 15_000;

@Injectable()
export class RealtimeService
  implements OnModuleInit, BeforeApplicationShutdown, OnApplicationShutdown
{
  private readonly logger = new Logger(RealtimeService.name);
  private readonly events$ = new Subject<LiveNotificationPayload>();
  private readonly shutdown$ = new Subject<void>();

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
      this.events$.next(payload);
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

  streamForMatch(matchId: string): Observable<MessageEvent> {
    const initial$ = of<MessageEvent>({
      type: 'connected',
      data: {
        type: 'connected',
        matchId,
        timestamp: new Date().toISOString(),
      },
    });

    const updates$ = this.events$.pipe(
      filter((event) => event.matchId === matchId),
      map<LiveNotificationPayload, MessageEvent>((event) => ({
        type: event.type,
        data: event,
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

    return merge(initial$, updates$, heartbeat$).pipe(
      takeUntil(this.shutdown$),
      finalize(() => {
        this.logger.debug(`Closed SSE stream for match ${matchId}`);
      }),
    );
  }

  streamForTournament(tournamentId: string): Observable<MessageEvent> {
    const initial$ = of<MessageEvent>({
      type: 'connected',
      data: {
        type: 'connected',
        tournamentId,
        timestamp: new Date().toISOString(),
      },
    });

    const updates$ = this.events$.pipe(
      filter((event) => event.tournamentId === tournamentId),
      map<LiveNotificationPayload, MessageEvent>((event) => ({
        type: event.type,
        data: event,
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

    return merge(initial$, updates$, heartbeat$).pipe(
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
        this.events$.next({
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

  private async connectListener(): Promise<void> {
    if (this.shuttingDown) {
      return;
    }

    const client = new Client({
      connectionString: this.config.get('DATABASE_URL', { infer: true }),
    });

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

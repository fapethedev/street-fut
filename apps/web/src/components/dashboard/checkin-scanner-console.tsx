'use client';

import type { AppLocale, CheckinResult } from '@street-fut/shared';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  CloudOff,
  DownloadCloud,
  RefreshCw,
  ShieldAlert,
  Upload,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import {
  enqueuePendingScan,
  listPendingScans,
  loadManifest,
  removePendingScans,
  saveManifest,
  verifyAndMarkOffline,
  type OfflineCheckinManifest,
  type PendingCheckinScan,
} from '@/lib/offline-checkin-store';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

interface CheckinScannerConsoleProps {
  locale: AppLocale;
  tournamentId: string;
}

interface ScanBanner {
  result: CheckinResult;
  ticketCode: string | null;
  holderName: string | null;
  at: string;
}

function subscribeNetwork(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getNetworkSnapshot() {
  return navigator.onLine;
}

function getNetworkServerSnapshot() {
  return true;
}

export function CheckinScannerConsole({
  locale,
  tournamentId,
}: CheckinScannerConsoleProps) {
  const t = useTranslations('dashboard.checkin');
  const tokenInputId = useId();
  const gateInputId = useId();
  const imageInputId = useId();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const syncingRef = useRef(false);

  const isOnline = useSyncExternalStore(
    subscribeNetwork,
    getNetworkSnapshot,
    getNetworkServerSnapshot,
  );
  const [manifest, setManifest] = useState<OfflineCheckinManifest | null>(null);
  const [pendingScans, setPendingScans] = useState<PendingCheckinScan[]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [gateLabel, setGateLabel] = useState('A');
  const [lastBanner, setLastBanner] = useState<ScanBanner | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const [cached, queued] = await Promise.all([
        loadManifest(tournamentId),
        listPendingScans(tournamentId),
      ]);
      if (cached) setManifest(cached);
      setPendingScans(queued);
    })();
  }, [tournamentId]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const syncPendingScans = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    setError(null);
    try {
      const queued = await listPendingScans(tournamentId);
      if (queued.length === 0) {
        setPendingScans([]);
        return;
      }
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tickets/checkins/sync', {
        body: {
          tournamentId,
          scans: queued.map((s) => ({
            clientScanId: s.clientScanId,
            token: s.token,
            scannedAt: s.scannedAt,
            gateLabel: s.gateLabel,
          })),
        },
      });
      if (!response.ok || !data) {
        setError(extractApiErrorMessage(apiError, response.statusText));
        return;
      }
      await removePendingScans(queued.map((s) => s.clientScanId));
      setPendingScans([]);
      setStatusMessage(t('syncedNotice', { count: data.results.length }));
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [locale, t, tournamentId]);

  useEffect(() => {
    const handleOnline = () => {
      void syncPendingScans();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [syncPendingScans]);

  async function handlePreloadManifest() {
    setLoadingManifest(true);
    setError(null);
    setStatusMessage(null);
    try {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.GET('/api/tournaments/{tournamentId}/checkin-manifest', {
        params: { path: { tournamentId } },
      });
      if (!response.ok || !data) {
        setError(extractApiErrorMessage(apiError, response.statusText));
        return;
      }
      await saveManifest(data);
      setManifest(data);
      setStatusMessage(t('manifestLoaded', { count: data.tickets.length }));
    } finally {
      setLoadingManifest(false);
    }
  }

  const processToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim();
      if (!trimmed) return;
      if (!manifest) {
        setError(t('preloadRequired'));
        return;
      }

      setError(null);
      const nowIso = new Date().toISOString();
      const { outcome, updatedManifest } = await verifyAndMarkOffline(
        manifest,
        trimmed,
        nowIso,
      );
      setManifest(updatedManifest);
      setLastBanner({
        result: outcome.result,
        ticketCode: outcome.ticket?.ticketCode ?? null,
        holderName: outcome.ticket?.holderName ?? null,
        at: nowIso,
      });

      if (outcome.result === 'ACCEPTED') {
        playSoundEffect('tapConfirm');
      } else {
        playSoundEffect('cardAlert');
      }

      const scan: PendingCheckinScan = {
        clientScanId: crypto.randomUUID(),
        tournamentId,
        token: trimmed,
        scannedAt: nowIso,
        gateLabel: gateLabel.trim() || null,
        localResult: outcome.result,
      };
      await enqueuePendingScan(scan);
      setPendingScans((prev) => [...prev, scan]);

      if (navigator.onLine) {
        void syncPendingScans();
      }
    },
    [gateLabel, manifest, syncPendingScans, t, tournamentId],
  );

  async function startCamera() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(t('cameraUnsupported'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);

      let lastDecoded = '';
      let lastDecodedAt = 0;

      const tick = () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        if (!currentVideo || !canvas || !streamRef.current) return;
        if (currentVideo.readyState >= 2) {
          canvas.width = currentVideo.videoWidth;
          canvas.height = currentVideo.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(img.data, img.width, img.height);
            if (decoded?.data) {
              const now = Date.now();
              if (decoded.data !== lastDecoded || now - lastDecodedAt > 3000) {
                lastDecoded = decoded.data;
                lastDecodedAt = now;
                void processToken(decoded.data);
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setError(t('cameraUnsupported'));
    }
  }

  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const bitmap = await createImageBitmap(file);
    const canvas = canvasRef.current ?? document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imgData.data, imgData.width, imgData.height);
    if (!code?.data) {
      setError(t('qrNotFoundInImage'));
      return;
    }
    await processToken(code.data);
  }

  const checkedInCount =
    manifest?.tickets.filter((item) => item.status === 'CHECKED_IN').length ?? 0;

  return (
    <div className="space-y-6" data-testid="checkin-scanner-console">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isOnline ? 'default' : 'destructive'}>
            {isOnline ? (
              <Wifi className="mr-1 h-3 w-3" aria-hidden="true" />
            ) : (
              <CloudOff className="mr-1 h-3 w-3" aria-hidden="true" />
            )}
            {isOnline ? t('online') : t('offline')}
          </Badge>
          {pendingScans.length > 0 && (
            <Badge variant="secondary" data-testid="pending-scans-badge">
              {t('pendingCount', { count: pendingScans.length })}
            </Badge>
          )}
        </div>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="space-y-0.5 text-sm">
          {manifest ? (
            <>
              <p className="font-bold text-foreground">
                {manifest.tournamentName} —{' '}
                {t('manifestSummary', {
                  total: manifest.tickets.length,
                  checkedIn: checkedInCount,
                })}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                {t('ed25519Ready')}
              </p>
            </>
          ) : (
            <p className="text-muted-foreground">{t('noManifest')}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={loadingManifest || !isOnline}
            onClick={() => void handlePreloadManifest()}
          >
            <DownloadCloud className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {loadingManifest ? t('loadingManifest') : t('preloadButton')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={syncing || pendingScans.length === 0 || !isOnline}
            onClick={() => void syncPendingScans()}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {t('syncNow')}
          </Button>
        </div>
      </section>

      {error && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
      {statusMessage && (
        <p role="status" className="text-sm font-medium text-primary">
          {statusMessage}
        </p>
      )}

      {lastBanner && (
        <div
          role="status"
          data-testid="checkin-result-banner"
          className={`flex items-center gap-3 rounded-2xl border-2 p-4 ${
            lastBanner.result === 'ACCEPTED'
              ? 'border-emerald-600 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              : lastBanner.result === 'ALREADY_CHECKED_IN'
                ? 'border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                : 'border-destructive bg-destructive/10 text-destructive'
          }`}
        >
          {lastBanner.result === 'ACCEPTED' ? (
            <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
          ) : lastBanner.result === 'ALREADY_CHECKED_IN' ? (
            <ShieldAlert className="h-8 w-8 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-8 w-8 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="text-lg font-extrabold">
              {t(`results.${lastBanner.result}`)}
            </p>
            {(lastBanner.holderName || lastBanner.ticketCode) && (
              <p className="text-sm font-medium">
                {lastBanner.holderName ?? ''}{' '}
                {lastBanner.ticketCode ? `(${lastBanner.ticketCode})` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-foreground">
              {t('cameraTitle')}
            </h2>
            <div className="flex gap-2">
              {cameraActive ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={stopCamera}
                >
                  {t('stopCamera')}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void startCamera()}
                >
                  <Camera className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {t('startCamera')}
                </Button>
              )}
              <label
                htmlFor={imageInputId}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-semibold hover:bg-muted"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {t('uploadImage')}
              </label>
              <input
                id={imageInputId}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleImageFile(e.target.files?.[0])}
              />
            </div>
          </div>
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full rounded-xl bg-black/90 ${cameraActive ? 'aspect-video' : 'hidden'}`}
          />
          <canvas ref={canvasRef} className="hidden" />
        </section>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualToken.trim()) return;
            void processToken(manualToken);
            setManualToken('');
          }}
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs"
        >
          <h2 className="text-sm font-bold text-foreground">
            {t('manualTitle')}
          </h2>
          <div className="space-y-1">
            <Label htmlFor={gateInputId}>{t('gateLabel')}</Label>
            <Input
              id={gateInputId}
              value={gateLabel}
              onChange={(e) => setGateLabel(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={tokenInputId}>{t('tokenLabel')}</Label>
            <Input
              id={tokenInputId}
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="SF1...."
              className="font-mono text-xs"
            />
          </div>
          <Button type="submit" disabled={!manualToken.trim()}>
            {t('verifyButton')}
          </Button>
        </form>
      </div>
    </div>
  );
}

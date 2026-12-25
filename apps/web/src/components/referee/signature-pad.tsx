'use client';

import {
  SIGNATURE_ROLES,
  type AppLocale,
  type SignatureRole,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eraser, PenTool } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { offlineMatchQueue } from '@/lib/offline-match-queue';
import { isLikelyNetworkError } from '@/lib/referee-optimistic';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

interface SignaturePadProps {
  matchId: string;
  locale: AppLocale;
  matchStatus: string;
  defaultRefereeName: string | null;
  homeTeamName: string;
  awayTeamName: string;
  isOnline: boolean;
  onOfflineQueued?: () => void;
}

export function SignaturePad({
  matchId,
  locale,
  matchStatus,
  defaultRefereeName,
  homeTeamName,
  awayTeamName,
  isOnline,
  onOfflineQueued,
}: SignaturePadProps) {
  const t = useTranslations('referee.signatures');
  const queryClient = useQueryClient();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const signerNameId = useId();

  const [selectedRole, setSelectedRole] = useState<SignatureRole>('REFEREE');
  const [signerName, setSignerName] = useState<string>(
    defaultRefereeName ?? '',
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signaturesQuery = useQuery({
    queryKey: ['match-signatures', matchId],
    enabled: isOnline,
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/matches/{id}/signatures',
        { params: { path: { id: matchId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 480;
    const height = 160;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#16201c';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hasStrokeRef.current = false;
  }, [selectedRole, matchStatus]);

  function getPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 480,
      y: ((event.clientY - rect.top) / rect.height) * 160,
    };
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = getPoint(event);
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    hasStrokeRef.current = true;
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function handlePointerUp() {
    drawingRef.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 480, 160);
    hasStrokeRef.current = false;
    setError(null);
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      signerRole: SignatureRole;
      signerName: string;
      signatureDataUrl: string;
    }) => {
      if (!navigator.onLine) {
        await offlineMatchQueue.enqueue({
          type: 'RECORD_SIGNATURE',
          matchId,
          payload,
        });
        onOfflineQueued?.();
        return { offline: true as const };
      }

      try {
        const api = createBrowserApiClient(locale);
        const { data, error: apiError, response } = await api.POST(
          '/api/matches/{id}/signatures',
          {
            params: { path: { id: matchId } },
            body: payload,
          },
        );
        if (!response.ok || !data) {
          throw new Error(extractApiErrorMessage(apiError, response.statusText));
        }
        return { offline: false as const, data };
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          await offlineMatchQueue.enqueue({
            type: 'RECORD_SIGNATURE',
            matchId,
            payload,
          });
          onOfflineQueued?.();
          return { offline: true as const };
        }
        throw err;
      }
    },
    onSuccess: async (res) => {
      setError(null);
      playSoundEffect('tapConfirm');
      setNotice(res.offline ? t('savedOffline') : t('savedOnline'));
      if (!res.offline) {
        await queryClient.invalidateQueries({
          queryKey: ['match-signatures', matchId],
        });
      }
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  function handleSave() {
    setError(null);
    setNotice(null);
    if (!hasStrokeRef.current || !canvasRef.current) {
      setError(t('emptyStroke'));
      return;
    }
    const resolvedName =
      signerName.trim() ||
      (selectedRole === 'REFEREE'
        ? (defaultRefereeName ?? t('roles.REFEREE'))
        : selectedRole === 'HOME_CAPTAIN'
          ? homeTeamName
          : awayTeamName);

    const dataUrl = canvasRef.current.toDataURL('image/png');
    saveMutation.mutate({
      signerRole: selectedRole,
      signerName: resolvedName,
      signatureDataUrl: dataUrl,
    });
  }

  if (matchStatus === 'SCHEDULED') {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card/60 p-4 text-center text-xs text-muted-foreground">
        {t('startRequired')}
      </section>
    );
  }

  const signatures = signaturesQuery.data ?? [];

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-xs"
      data-testid="signature-pad-section"
    >
      <div className="mb-3 space-y-0.5">
        <div className="flex items-center gap-2">
          <PenTool className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {SIGNATURE_ROLES.map((role) => {
          const isSigned = signatures.some((s) => s.signerRole === role);
          const isSelected = selectedRole === role;
          return (
            <button
              key={role}
              type="button"
              onClick={() => {
                setSelectedRole(role);
                setError(null);
                setNotice(null);
                if (role === 'REFEREE') {
                  setSignerName(defaultRefereeName ?? '');
                } else if (role === 'HOME_CAPTAIN') {
                  setSignerName(homeTeamName);
                } else {
                  setSignerName(awayTeamName);
                }
              }}
              className={`flex min-h-10 flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                isSelected
                  ? 'border-primary bg-primary/12 text-foreground ring-1 ring-primary/30'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="truncate">{t(`roles.${role}`)}</span>
              {isSigned && (
                <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  {t('signedBadge')}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor={signerNameId}>{t('signerNameLabel')}</Label>
          <Input
            id={signerNameId}
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            placeholder={t('signerNamePlaceholder')}
          />
        </div>

        <canvas
          ref={canvasRef}
          data-testid="signature-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="h-36 w-full cursor-crosshair touch-none rounded-xl border-2 border-dashed border-border bg-white shadow-inner"
        />

        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs font-medium text-primary">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={clearCanvas}
          >
            <Eraser className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('clearButton')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saveMutation.isPending}
            onClick={handleSave}
            className="flex-1"
          >
            <PenTool className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {saveMutation.isPending ? t('saving') : t('saveButton')}
          </Button>
        </div>
      </div>

      {signatures.length > 0 && (
        <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
          {signatures.map((sig) => (
            <div
              key={sig.id}
              className="rounded-xl border border-border bg-muted/30 p-2"
            >
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span className="font-bold text-foreground">
                  {t(`roles.${sig.signerRole}`)}
                </span>
                <Badge variant="default" className="px-1.5 py-0 text-[9px]">
                  {t('signedBadge')}
                </Badge>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sig.signatureDataUrl}
                alt={`${sig.signerRole} — ${sig.signerName}`}
                className="my-1.5 h-10 w-full rounded bg-white object-contain p-0.5"
              />
              <p className="truncate text-[10px] font-medium text-foreground">
                {sig.signerName}
              </p>
              <p className="truncate font-mono text-[9px] text-muted-foreground">
                {t('hashLabel')}: {sig.scoreSha256.slice(0, 12)}…
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

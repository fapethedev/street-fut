'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import {
  isSoundEnabled,
  playSoundEffect,
  setSoundEnabled,
} from '@/lib/sound-engine';

function subscribeSound(callback: () => void): () => void {
  window.addEventListener('street-fut:sound-change', callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('street-fut:sound-change', callback);
    window.removeEventListener('storage', callback);
  };
}

export function SoundToggle() {
  const t = useTranslations('common.controls');
  const enabled = useSyncExternalStore(
    subscribeSound,
    isSoundEnabled,
    () => true,
  );

  function handleToggle() {
    const next = !enabled;
    setSoundEnabled(next);
    if (next) {
      playSoundEffect('tapConfirm');
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleToggle}
      aria-pressed={enabled}
      aria-label={enabled ? t('muteAudio') : t('enableAudio')}
      title={enabled ? t('muteAudio') : t('enableAudio')}
      className="h-9 w-9 p-0"
    >
      {enabled ? (
        <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
      ) : (
        <VolumeX className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      )}
    </Button>
  );
}

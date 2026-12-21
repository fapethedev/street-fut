'use client';

import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { playSoundEffect } from '@/lib/sound-engine';

const THEME_STORAGE_KEY = 'street_fut_theme';

export function ThemeToggle() {
  const t = useTranslations('common.controls');
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    // Read once on mount without triggering cascaded render warning via rAF
    const id = requestAnimationFrame(() => setDark(isDark));
    return () => cancelAnimationFrame(id);
  }, []);

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
    playSoundEffect('tapConfirm');
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      aria-label={dark ? t('switchToLight') : t('switchToDark')}
      title={dark ? t('switchToLight') : t('switchToDark')}
      className="h-9 w-9 p-0"
    >
      {dark ? (
        <Sun className="h-4 w-4 text-primary" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}

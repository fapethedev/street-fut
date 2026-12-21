'use client';

import { Home, LayoutDashboard, LogIn, Menu, Trophy, User, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { StreetFutLogo } from '@/components/brand/street-fut-logo';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { playSoundEffect } from '@/lib/sound-engine';

export function MobileNavSheet() {
  const t = useTranslations('common');
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openSheet() {
    playSoundEffect('tapConfirm');
    dialogRef.current?.showModal();
  }

  function closeSheet() {
    dialogRef.current?.close();
  }

  const navItems = [
    { href: '/' as const, label: t('nav.home'), icon: Home },
    { href: '/tournaments' as const, label: t('nav.tournaments'), icon: Trophy },
    {
      href: '/dashboard' as const,
      label: t('nav.dashboard'),
      icon: LayoutDashboard,
    },
    {
      href: '/dashboard/profile' as const,
      label: t('nav.profile'),
      icon: User,
    },
    { href: '/auth/login' as const, label: t('nav.login'), icon: LogIn },
  ];

  return (
    <div className="sm:hidden">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={openSheet}
        aria-label={t('nav.openMenu')}
        className="h-9 w-9 p-0"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>

      <dialog
        ref={dialogRef}
        aria-label={t('appName')}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeSheet();
        }}
        className="m-0 ml-auto h-full max-h-none w-72 border-l border-border bg-card p-5 text-card-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <StreetFutLogo variant="mark" size={32} />
            <span className="text-base font-extrabold tracking-tight">
              {t('appName')}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={closeSheet}
            aria-label={t('nav.closeMenu')}
            className="h-9 w-9 p-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <nav className="mt-5 flex flex-col gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeSheet}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </dialog>
    </div>
  );
}

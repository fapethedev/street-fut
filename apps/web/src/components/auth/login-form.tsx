'use client';

import type { AppLocale } from '@street-fut/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useRouter } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

type AuthTab = 'password' | 'register' | 'magicLink';

export function LoginForm() {
  const locale = useLocale() as AppLocale;
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const router = useRouter();

  const [tab, setTab] = useState<AuthTab>('password');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setErrorMessage(null);

    const fetchOptions = {
      headers: {
        'Accept-Language': locale,
      },
    };

    try {
      if (tab === 'magicLink') {
        const result = await authClient.signIn.magicLink({
          email,
          callbackURL: `/${locale}/dashboard`,
          fetchOptions,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? tErrors('genericAuth'));
        } else {
          setFeedback(t('feedback.magicLinkSent'));
        }
      } else if (tab === 'register') {
        const result = await authClient.signUp.email({
          name,
          email,
          password,
          fetchOptions,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? tErrors('genericAuth'));
        } else {
          setFeedback(t('feedback.accountCreated'));
          router.push('/dashboard');
        }
      } else {
        const result = await authClient.signIn.email({
          email,
          password,
          fetchOptions,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? tErrors('genericAuth'));
        } else {
          setFeedback(t('feedback.signedIn'));
          router.push('/dashboard');
        }
      }
    } catch {
      setErrorMessage(tErrors('genericAuth'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>{t('heading')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1">
          {(['password', 'register', 'magicLink'] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={tab === item ? 'default' : 'ghost'}
              onClick={() => {
                setTab(item);
                setErrorMessage(null);
                setFeedback(null);
              }}
            >
              {t(`tabs.${item}`)}
            </Button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'register' && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">{t('fields.name')}</Label>
              <Input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('fields.namePlaceholder')}
                autoComplete="name"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="auth-email">{t('fields.email')}</Label>
            <Input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('fields.emailPlaceholder')}
              autoComplete="email"
            />
          </div>

          {tab !== 'magicLink' && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">{t('fields.password')}</Label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('fields.passwordPlaceholder')}
                autoComplete={
                  tab === 'register' ? 'new-password' : 'current-password'
                }
              />
            </div>
          )}

          {errorMessage && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorMessage}
            </p>
          )}

          {feedback && (
            <p className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
              {feedback}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting
              ? t('actions.submitting')
              : tab === 'magicLink'
                ? t('actions.sendMagicLink')
                : tab === 'register'
                  ? t('actions.signUp')
                  : t('actions.signIn')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

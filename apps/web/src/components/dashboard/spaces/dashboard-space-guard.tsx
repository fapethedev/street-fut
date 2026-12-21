import { getTranslations } from 'next-intl/server';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Link } from '@/i18n/navigation';

export async function DashboardAuthRequiredCard() {
  const [t, tCommon] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('common.actions'),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('authRequired')}</CardTitle>
        <CardDescription>{t('phaseNotice')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/auth/login" className={buttonVariants()}>
          {tCommon('signIn')}
        </Link>
      </CardContent>
    </Card>
  );
}

export async function DashboardRestrictedCard() {
  const [tSidebar, tOps] = await Promise.all([
    getTranslations('dashboard.sidebar'),
    getTranslations('dashboard.ops'),
  ]);

  return (
    <Card data-testid="dashboard-restricted-card">
      <CardHeader>
        <CardTitle>{tSidebar('restrictedTitle')}</CardTitle>
        <CardDescription>{tSidebar('restrictedDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/dashboard" className={buttonVariants({ variant: 'outline' })}>
          {tOps('backToDashboard')}
        </Link>
      </CardContent>
    </Card>
  );
}

export async function DashboardNoOrgCard() {
  const [tOrg, tOps] = await Promise.all([
    getTranslations('dashboard.org'),
    getTranslations('dashboard.ops'),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tOrg('title')}</CardTitle>
        <CardDescription>{tOrg('noneSelected')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/dashboard" className={buttonVariants()}>
          {tOps('backToDashboard')}
        </Link>
      </CardContent>
    </Card>
  );
}

import { getTranslations } from 'next-intl/server';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export default async function LocaleNotFoundPage() {
  const [tErrors, tCommon] = await Promise.all([
    getTranslations('errors'),
    getTranslations('common.actions'),
  ]);

  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-2xl font-bold">{tErrors('notFoundTitle')}</h1>
      <p className="text-sm text-muted-foreground">
        {tErrors('notFoundDescription')}
      </p>
      <Link href="/" className={buttonVariants()}>
        {tCommon('backHome')}
      </Link>
    </div>
  );
}

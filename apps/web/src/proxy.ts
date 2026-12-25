import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  /**
   * CRITICAL: Exclude `/api/*` (Better Auth & NestJS rewrites), `/internal/*`
   * (on-demand cache revalidation), `/og/*` (next/og Satori image routes),
   * Next.js internals, Serwist service worker (`/sw.js`), PWA manifest
   * (`/manifest.webmanifest`), SEO files and static files.
   */
  matcher: [
    '/((?!api|internal|og|_next|_vercel|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|.*\\..*).*)',
  ],
};

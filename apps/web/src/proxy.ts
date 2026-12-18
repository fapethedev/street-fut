import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  /**
   * CRITICAL: Exclude `/api/*` (Better Auth & NestJS rewrites), `/internal/*`
   * (on-demand cache revalidation), Next.js internals, Serwist service worker
   * (`/sw.js`), PWA manifest (`/manifest.webmanifest`), SEO files and static files.
   */
  matcher: [
    '/((?!api|internal|_next|_vercel|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|.*\\..*).*)',
  ],
};

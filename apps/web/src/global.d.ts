import type { AppLocale } from '@street-fut/shared';
import type messages from '../messages/fr.json';

declare module 'next-intl' {
  interface AppConfig {
    Locale: AppLocale;
    Messages: typeof messages;
  }
}

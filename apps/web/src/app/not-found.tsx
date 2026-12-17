import { redirect } from 'next/navigation';
import { DEFAULT_LOCALE } from '@street-fut/shared';

export default function GlobalNotFound() {
  redirect(`/${DEFAULT_LOCALE}`);
}

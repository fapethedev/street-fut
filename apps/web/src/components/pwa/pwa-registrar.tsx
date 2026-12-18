'use client';

import { useEffect } from 'react';

export function PwaRegistrar() {
  useEffect(() => {
    const shouldRegister =
      process.env.NODE_ENV === 'production' ||
      process.env.NEXT_PUBLIC_SW_ENABLED === 'true';

    if (!shouldRegister || !('serviceWorker' in navigator)) {
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Non-blocking: offline IndexedDB queue remains active even without SW registration.
      });
  }, []);

  return null;
}

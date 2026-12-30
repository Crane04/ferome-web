import { createError, statusCodes } from './errors';

type GoogleId = typeof google.accounts.id;

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleId> | null = null;

export function getLoadedGoogleId(): GoogleId | undefined {
  return typeof window === 'undefined' ? undefined : window.google?.accounts?.id;
}

/** Loads Google Identity Services once. A failed load is retried on the next call. */
export function loadGoogleId(): Promise<GoogleId> {
  const loaded = getLoadedGoogleId();
  if (loaded) return Promise.resolve(loaded);

  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = null;
      script.remove();
      reject(
        createError(
          statusCodes.PLAY_SERVICES_NOT_AVAILABLE,
          `Google Identity Services could not be loaded from ${SCRIPT_URL}. ` +
            'Check the network connection, ad blockers, and any Content-Security-Policy.',
        ),
      );
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const googleId = getLoadedGoogleId();
      if (googleId) resolve(googleId);
      else fail();
    };
    document.head.appendChild(script);
  });
  return loading;
}

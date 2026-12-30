import type {
  ConfigureParams,
  GoogleSignin as PackageGoogleSignin,
  SignInParams,
  SignInResponse,
} from '@react-native-google-signin/google-signin';
import { createError, missingClientId, notSupported, statusCodes } from './errors';
import { getLoadedGoogleId, loadGoogleId } from './gis';
import { GOOGLE_BUTTON_WIDTH, openSignInModal } from './modal';
import { cancelled, noSavedCredentialFound, success } from './responses';
import { readIdToken, type Session } from './token';

/** The scopes an ID token already covers. */
const BASIC_SCOPES = new Set([
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
]);

let config: ConfigureParams = {};
// Memory only, on purpose: a reload signs the user out.
let session: Session | null = null;
let supersedeActiveSignIn: (() => void) | null = null;

function requireClientId(): string {
  if (typeof document === 'undefined') {
    throw createError(statusCodes.NULL_PRESENTER, 'signIn() can only run in a browser, not during server rendering.');
  }
  if (config.offlineAccess) {
    throw notSupported('offlineAccess (serverAuthCode)', 'Remove it from GoogleSignin.configure() to sign in on web.');
  }
  const extraScopes = (config.scopes ?? []).filter((scope) => !BASIC_SCOPES.has(scope));
  if (extraScopes.length > 0) {
    throw notSupported(
      `Requesting extra scopes (${extraScopes.join(', ')})`,
      'Google ID tokens only cover openid, email and profile.',
    );
  }
  const clientId = config.webClientId?.trim();
  if (!clientId) throw missingClientId();
  return clientId;
}

async function signIn(params: SignInParams = {}): Promise<SignInResponse> {
  const clientId = requireClientId();
  supersedeActiveSignIn?.();

  return new Promise<SignInResponse>((resolve, reject) => {
    let settled = false;
    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      supersedeActiveSignIn = null;
      modal.close();
      finish();
    };
    const modal = openSignInModal(() => settle(() => resolve(cancelled)));

    // Like the package: the earlier call rejects and the newer one takes over.
    supersedeActiveSignIn = () =>
      settle(() =>
        reject(createError(statusCodes.IN_PROGRESS, 'signIn() was called again before this sign-in finished.')),
      );

    modal.setStatus('Loading Google…');
    loadGoogleId()
      .then((googleId) => {
        if (settled) return;
        googleId.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          // Where the browser supports it (Chrome), sign in through the browser's own
          // dialog. A popup cannot report back under Cross-Origin-Opener-Policy: same-origin.
          use_fedcm_for_button: true,
          hd: config.hostedDomain || undefined,
          login_hint: params.loginHint || undefined,
          callback: ({ credential }) => {
            // Google does not say when its popup closes, so a result can arrive
            // after the user cancelled here. It must not sign them in.
            settle(() => {
              try {
                session = readIdToken(credential);
                resolve(success(session.user));
              } catch (error) {
                reject(error);
              }
            });
          },
        });
        googleId.renderButton(modal.buttonContainer, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          width: GOOGLE_BUTTON_WIDTH,
          // The button lives in Google's iframe, which would swallow Escape.
          click_listener: () => setTimeout(() => !settled && modal.focusCancel()),
        });
        modal.setStatus('Continue with your Google account.');
      })
      .catch((error) => settle(() => reject(error)));
  });
}

async function revokeAccess(): Promise<null> {
  const googleId = getLoadedGoogleId();
  const current = session;
  if (!current || !googleId) {
    throw createError(statusCodes.SIGN_IN_REQUIRED, 'revokeAccess() needs a signed-in user.');
  }
  return new Promise((resolve, reject) => {
    googleId.revoke(current.user.user.id, ({ successful, error }) => {
      if (!successful) {
        reject(createError('REVOKE_FAILED', `Google could not revoke access: ${error ?? 'unknown error'}.`));
        return;
      }
      if (session === current) session = null;
      resolve(null);
    });
  });
}

export const GoogleSignin: typeof PackageGoogleSignin = {
  configure(options: ConfigureParams = {}) {
    config = options;
  },
  // There are no Play Services to check in a browser. iOS answers the same way.
  hasPlayServices: async () => true,
  signIn,
  async signInSilently() {
    return session && session.expiresAt > Date.now() ? success(session.user) : noSavedCredentialFound;
  },
  async signOut() {
    session = null;
    getLoadedGoogleId()?.disableAutoSelect();
    return null;
  },
  revokeAccess,
  hasPreviousSignIn: () => session !== null,
  getCurrentUser: () => session?.user ?? null,
  async addScopes() {
    throw notSupported('addScopes()', 'Google ID tokens only cover openid, email and profile.');
  },
  async getTokens() {
    throw notSupported('getTokens()', 'There is no access token on web. Use the idToken returned by signIn().');
  },
  async clearCachedAccessToken() {
    throw notSupported('clearCachedAccessToken()', 'There is no access token on web.');
  },
};

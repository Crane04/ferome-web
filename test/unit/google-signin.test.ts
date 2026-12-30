// @vitest-environment jsdom
import type * as RealPackage from '@react-native-google-signin/google-signin';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeIdToken } from '../fake-token';

const CLIENT_ID = 'test.apps.googleusercontent.com';

let api: typeof RealPackage;
let google: ReturnType<typeof createGoogleMock>;

function createGoogleMock() {
  return {
    initialize: vi.fn(),
    renderButton: vi.fn(),
    disableAutoSelect: vi.fn(),
    revoke: vi.fn(),
  };
}

const script = () => document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
const dialog = () => document.querySelector('dialog');
const cancelButton = () => dialog()!.querySelector('button')!;

function finishScriptLoad() {
  (window as any).google = { accounts: { id: google } };
  script()!.onload!(new Event('load'));
}

/** Waits for Google's button, then returns a function that acts as Google's reply. */
async function googleReady(call = 1) {
  await vi.waitFor(() => expect(google.renderButton).toHaveBeenCalledTimes(call));
  const { callback } = google.initialize.mock.calls[call - 1]![0];
  return (credential: string) => callback({ credential, select_by: 'btn' });
}

async function signInAs(credential = fakeIdToken()) {
  const calls = google.renderButton.mock.calls.length;
  const promise = api.GoogleSignin.signIn();
  if (!(window as any).google) finishScriptLoad();
  (await googleReady(calls + 1))(credential);
  return promise;
}

beforeEach(async () => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  delete (window as any).google;
  localStorage.clear();
  sessionStorage.clear();
  google = createGoogleMock();
  // jsdom has no modal dialogs. The real ones are covered by the e2e tests.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
  vi.resetModules();
  // The type annotation proves the translator matches the package's public types.
  const translator: typeof RealPackage = await import('../../src/translators/google-signin');
  api = translator;
  api.GoogleSignin.configure({ webClientId: CLIENT_ID });
});

describe('signIn', () => {
  it('returns the real ID token and the package user shape', async () => {
    const token = fakeIdToken();
    const response = await signInAs(token);
    const data = {
      user: {
        id: '1234567890',
        email: 'zoe@example.com',
        name: 'Zoë Müller',
        givenName: 'Zoë',
        familyName: 'Müller',
        photo: 'https://example.com/zoe.png',
      },
      scopes: ['openid', 'email', 'profile'],
      idToken: token,
      serverAuthCode: null,
    };
    expect(response).toEqual({ type: 'success', data });
    expect(api.isSuccessResponse(response)).toBe(true);
    expect(api.GoogleSignin.getCurrentUser()).toEqual(data);
    expect(api.GoogleSignin.hasPreviousSignIn()).toBe(true);
    expect(dialog()).toBeNull();
  });

  it('passes the client ID, domain and login hint to Google', async () => {
    api.GoogleSignin.configure({ webClientId: CLIENT_ID, hostedDomain: 'example.com' });
    const promise = api.GoogleSignin.signIn({ loginHint: 'zoe@example.com' });
    finishScriptLoad();
    const reply = await googleReady();
    expect(google.initialize.mock.calls[0]![0]).toMatchObject({
      client_id: CLIENT_ID,
      use_fedcm_for_button: true,
      hd: 'example.com',
      login_hint: 'zoe@example.com',
    });
    reply(fakeIdToken());
    await promise;
  });

  it('uses null for profile fields Google leaves out', async () => {
    const response = await signInAs(fakeIdToken({ name: undefined, picture: undefined, family_name: undefined }));
    expect(response.data?.user).toMatchObject({ name: null, photo: null, familyName: null });
  });

  it('keeps the token out of storage and logs', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name));
    await signInAs();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it('rejects an unreadable token without leaking it', async () => {
    const error = await signInAs('secret-garbage').catch((reason) => reason);
    expect(error.message).toMatch(/could not be read/);
    expect(error.message).not.toContain('secret-garbage');
    expect(api.GoogleSignin.getCurrentUser()).toBeNull();
  });

  it('returns the cancelled response and ignores a late result', async () => {
    const promise = api.GoogleSignin.signIn();
    finishScriptLoad();
    const reply = await googleReady();
    cancelButton().click();
    const response = await promise;
    expect(response).toEqual({ type: 'cancelled', data: null });
    expect(api.isCancelledResponse(response)).toBe(true);
    reply(fakeIdToken());
    expect(api.GoogleSignin.getCurrentUser()).toBeNull();
  });

  it('can be cancelled while Google is still loading', async () => {
    const promise = api.GoogleSignin.signIn();
    cancelButton().click();
    await expect(promise).resolves.toEqual({ type: 'cancelled', data: null });
    finishScriptLoad();
    await new Promise((resolve) => setTimeout(resolve));
    expect(google.renderButton).not.toHaveBeenCalled();
  });

  it('rejects the first call with IN_PROGRESS when a second one starts', async () => {
    const first = api.GoogleSignin.signIn();
    const firstError = first.catch((reason) => reason);
    const second = api.GoogleSignin.signIn();
    const error = await firstError;
    expect(api.isErrorWithCode(error)).toBe(true);
    expect(error.code).toBe(api.statusCodes.IN_PROGRESS);
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    finishScriptLoad();
    (await googleReady())(fakeIdToken());
    await expect(second).resolves.toMatchObject({ type: 'success' });
  });

  it('explains a missing client ID', async () => {
    api.GoogleSignin.configure({});
    const error = await api.GoogleSignin.signIn().catch((reason) => reason);
    expect(error.code).toBe('DEVELOPER_ERROR');
    expect(error.message).toContain('https://console.cloud.google.com/auth/clients');
    expect(error.message).toContain('http://localhost:8081');
    expect(dialog()).toBeNull();
  });

  it('reports a script load failure and can retry', async () => {
    const promise = api.GoogleSignin.signIn();
    script()!.onerror!(new Event('error'));
    await expect(promise).rejects.toMatchObject({ code: api.statusCodes.PLAY_SERVICES_NOT_AVAILABLE });
    expect(dialog()).toBeNull();
    expect(script()).toBeNull();
    await expect(signInAs()).resolves.toMatchObject({ type: 'success' });
  });

  it.each([
    ['offlineAccess', { offlineAccess: true }],
    ['extra scopes', { scopes: ['https://www.googleapis.com/auth/drive'] }],
  ])('rejects %s without breaking configure()', async (_name, options) => {
    api.GoogleSignin.configure({ webClientId: CLIENT_ID, ...options });
    await expect(api.GoogleSignin.signIn()).rejects.toThrow(/not supported on web yet/);
    expect(dialog()).toBeNull();
  });

  it('accepts the basic scopes', async () => {
    api.GoogleSignin.configure({ webClientId: CLIENT_ID, scopes: ['email', 'profile'] });
    await expect(signInAs()).resolves.toMatchObject({ type: 'success' });
  });
});

describe('session', () => {
  it('signs out', async () => {
    await signInAs();
    await expect(api.GoogleSignin.signOut()).resolves.toBeNull();
    expect(api.GoogleSignin.getCurrentUser()).toBeNull();
    expect(api.GoogleSignin.hasPreviousSignIn()).toBe(false);
    expect(google.disableAutoSelect).toHaveBeenCalled();
  });

  it('signs in silently only while the token is valid', async () => {
    await expect(api.GoogleSignin.signInSilently()).resolves.toEqual({ type: 'noSavedCredentialFound', data: null });
    await signInAs();
    await expect(api.GoogleSignin.signInSilently()).resolves.toMatchObject({ type: 'success' });
    await signInAs(fakeIdToken({ exp: 1 }));
    const expired = await api.GoogleSignin.signInSilently();
    expect(api.isNoSavedCredentialFoundResponse(expired)).toBe(true);
  });

  it('revokes access through Google', async () => {
    await expect(api.GoogleSignin.revokeAccess()).rejects.toMatchObject({ code: api.statusCodes.SIGN_IN_REQUIRED });
    await signInAs();
    google.revoke.mockImplementationOnce((_hint, done) => done({ successful: false, error: 'denied' }));
    await expect(api.GoogleSignin.revokeAccess()).rejects.toThrow(/denied/);
    expect(api.GoogleSignin.getCurrentUser()).not.toBeNull();
    google.revoke.mockImplementationOnce((_hint, done) => done({ successful: true }));
    await expect(api.GoogleSignin.revokeAccess()).resolves.toBeNull();
    expect(google.revoke).toHaveBeenLastCalledWith('1234567890', expect.any(Function));
    expect(api.GoogleSignin.getCurrentUser()).toBeNull();
  });
});

describe('unsupported methods', () => {
  it.each([
    ['getTokens', () => api.GoogleSignin.getTokens()],
    ['addScopes', () => api.GoogleSignin.addScopes({ scopes: ['email'] })],
    ['clearCachedAccessToken', () => api.GoogleSignin.clearCachedAccessToken('token')],
  ])('%s throws a clear error', async (name, call) => {
    await expect(call()).rejects.toThrow(new RegExp(`${name}.*not supported on web yet`));
  });
});

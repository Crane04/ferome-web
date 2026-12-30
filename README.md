# @ferome/web

Makes Expo packages that have no web support really work on Expo web, without changing your app code.

Version one supports one package: the free [`@react-native-google-signin/google-signin`](https://github.com/react-native-google-signin/google-signin). On web, sign-in goes through Google Identity Services and returns a real Google ID token. iOS and Android are untouched.

## Know before you start

- **Reloading the page signs the user out.** Tokens are kept in memory only, never in `localStorage`. If users should stay signed in, send the ID token to your backend and create your own session.
- **`offlineAccess` and extra scopes are not supported yet.** With either one set, `signIn()` rejects with a "not supported on web yet" error. There is no `serverAuthCode` or access token on web.
- **`revokeAccess()` affects your whole Google Cloud project.** Google removes the user's access for every client in the project, including your iOS and Android apps. Use `signOut()` for ordinary sign-out.
- **Your backend must verify the ID token.** The user details are decoded for display only; nothing in the browser checks the signature.

## Install

```sh
npx expo install react-dom react-native-web
npm install @ferome/web
```

Then wrap your Metro config in `metro.config.js`:

```js
const { getDefaultConfig } = require('expo/metro-config');
const { withFerome } = require('@ferome/web/metro');

module.exports = withFerome(getDefaultConfig(__dirname));
```

Restart Expo. Keep importing `@react-native-google-signin/google-signin` as usual.

An existing `resolver.resolveRequest` keeps working if it is set before `withFerome` wraps the config. To turn a translator off:

```js
module.exports = withFerome(config, { translators: { 'google-signin': false } });
```

## Google setup

1. Open [Google Cloud Clients](https://console.cloud.google.com/auth/clients) and create or select a project. If asked, fill in the app name and support email first.
2. Choose **Create client**, then the application type **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost`
   - `http://localhost:8081` (Expo's default port; add any other port you use)
   - your production origin, such as `https://example.com`
4. Redirect URIs can stay empty.
5. Pass the client ID to `configure()`:

```ts
GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
```

While the project's publishing status is "Testing", add each account you sign in with under **Audience → Test users**. If Google reports `origin_mismatch`, check that the origin matches exactly. Changes can take a few minutes to apply.

## What works

| API | On web |
|---|---|
| `configure` | Uses `webClientId` and `hostedDomain`. Options for one mobile platform are ignored. |
| `signIn` | Opens a dialog containing Google's official button. Supports `loginHint`. |
| `signOut`, `getCurrentUser`, `hasPreviousSignIn` | Work on the in-memory session. |
| `signInSilently` | Returns the current user while their token is valid (one hour), otherwise `noSavedCredentialFound`. |
| `revokeAccess` | Revokes access through Google. See the warning above. |
| `hasPlayServices` | Always `true`, as on iOS. |
| `GoogleSigninButton`, `statusCodes`, response and error helpers | Same names and shapes as the package. |
| `getTokens`, `addScopes`, `clearCachedAccessToken` | Throw "not supported on web yet". |

### How sign-in behaves

- Google issues ID tokens only through its own button or prompt. Your button, or `GoogleSigninButton`, opens a dialog, and the user then clicks Google's button there. That is two clicks.
- Escape or **Cancel** returns the package's normal `cancelled` response. Google does not report when its own window is closed, so the dialog stays open for another try.
- If `signIn()` is called while another is open, the first call rejects with `IN_PROGRESS` and the new one takes over, as on Android.
- `hostedDomain` only filters the accounts Google offers. Check the token's `hd` claim on your backend.

### Error codes specific to web

| Code | Meaning |
|---|---|
| `DEVELOPER_ERROR` | `webClientId` is missing. |
| `PLAY_SERVICES_NOT_AVAILABLE` | Google's script could not load. |
| `NOT_SUPPORTED_ON_WEB` | The method or option is not supported yet. |
| `NULL_PRESENTER` | `signIn()` was called during server rendering. |
| `INVALID_ID_TOKEN` | Google's response could not be read. |
| `REVOKE_FAILED` | Google refused to revoke access. |

## Verifying the token

Send `idToken` to your backend over HTTPS. Check its signature, `aud` (your web client ID), `iss` and `exp`, preferably with a [Google library](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Identify users by `sub`, not by email.

## Cross-origin headers and expo-sqlite

`expo-sqlite` on web needs `Cross-Origin-Opener-Policy: same-origin` and a `Cross-Origin-Embedder-Policy`. The opener policy cuts the link between a page and its popups, which Google's popup needs. To avoid that, this package asks Google to use the browser's own sign-in dialog (FedCM) where it exists. Other browsers fall back to the popup.

<!-- coop-results -->
> Completed sign-ins under these headers have not been confirmed with a real Google account yet. So far, in Chrome, Google's button and sign-in screen open with no headers, with `same-origin-allow-popups`, with `same-origin`, and with `same-origin` plus `credentialless`.
<!-- /coop-results -->

If you use a Content-Security-Policy, allow [Google's sources](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy).

## Supported versions

| Package | Version |
|---|---|
| Expo SDK | 58 |
| React / React Native | 19.3.0 / 0.88.2 |
| react-native-web | 0.21.4 |
| Metro | 0.88.2 |
| `@react-native-google-signin/google-signin` | 17.0.0 |
| Node | 22.13 or later |

## Development

```sh
nvm use
npm install
npm run build
cp example/.env.example example/.env   # then add your client ID
cd example && npx expo start --web
```

- `npm test` runs type checks, unit tests, exports of the example for all platforms, and browser tests in your installed Google Chrome. Google is mocked in tests only.
- `npm run example:headers -- same-origin credentialless` serves the exported example with those opener and embedder policies.
- To add a translator, create a folder in `src/translators` and add one entry to `src/core/registry.ts`.

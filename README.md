# @ferome/web

Makes Expo packages that have no web support really work on Expo web, without changing your app code.

## The problem

Many Expo and React Native packages only work on iOS and Android. Run the same app on web and the import crashes, the component renders nothing, or the method throws. The usual fix is to write a second version of that feature with `Platform.OS` checks or `.web.tsx` files.

## The idea

A browser can often do the same job through a different API. `@ferome/web` contains **translators**: browser implementations that keep a package's own exports, types, return values and error codes. You add one line to your Metro config, and your app keeps its normal imports:

```
import { ... } from 'some-native-package'

  iOS, Android  →  the real package, exactly as before
  Web           →  the @ferome/web translator  →  a real browser API
```

- **It is not a simulator.** Translators do the real work and never return fake users, tokens or success results.
- **Gaps are explicit.** If the browser version cannot do something yet, it throws a clear "not supported on web yet" error.
- **Only web changes.** Imports are redirected while Metro bundles for web, and only for exact package names. Nothing in `node_modules` is modified.

## Supported packages

| Package | Translator name | On web it uses |
|---|---|---|
| [`@react-native-google-signin/google-signin`](https://github.com/react-native-google-signin/google-signin) (free version) | [`google-signin`](#google-sign-in) | Google Identity Services |

This is the first translator. Packages not listed here behave as they do without `@ferome/web`.

**Before you use Google Sign-In on web:**

- **Reloading the page signs the user out.** Tokens are kept in memory only, never in `localStorage`. If users should stay signed in, send the ID token to your backend and create your own session.
- **`offlineAccess` and extra scopes are not supported yet.** With either one set, `signIn()` rejects with a "not supported on web yet" error. There is no `serverAuthCode` or access token on web.
- **`revokeAccess()` affects your whole Google Cloud project.** Google removes the user's access for every client in the project, including your iOS and Android apps. Use `signOut()` for ordinary sign-out.
- **Your backend must verify the ID token.** The user details are decoded for display only; nothing in the browser checks the signature.

## Install

```sh
npx expo install react-dom react-native-web
npm install @ferome/web
```

Wrap your Metro config in `metro.config.js`:

```js
const { getDefaultConfig } = require('expo/metro-config');
const { withFerome } = require('@ferome/web/metro');

module.exports = withFerome(getDefaultConfig(__dirname));
```

Restart Expo. Keep importing supported packages as usual; some, like Google Sign-In, also need the setup described in their section.

## Options

Every translator is on by default, and only affects your app if you import its package. To turn one off, use its name from the table above:

```js
module.exports = withFerome(config, { translators: { 'google-signin': false } });
```

If you have your own `resolver.resolveRequest`, set it before `withFerome` wraps the config. It is still called for everything `@ferome/web` does not handle.

## Google Sign-In

### Google setup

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

### What works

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

#### How sign-in behaves

- Google issues ID tokens only through its own button or prompt. Your button, or `GoogleSigninButton`, opens a dialog, and the user then clicks Google's button there. That is two clicks.
- Escape or **Cancel** returns the package's normal `cancelled` response. Google does not report when its own window is closed, so the dialog stays open for another try.
- If `signIn()` is called while another is open, the first call rejects with `IN_PROGRESS` and the new one takes over, as on Android.
- `hostedDomain` only filters the accounts Google offers. Check the token's `hd` claim on your backend.

#### Error codes specific to web

| Code | Meaning |
|---|---|
| `DEVELOPER_ERROR` | `webClientId` is missing. |
| `PLAY_SERVICES_NOT_AVAILABLE` | Google's script could not load. |
| `NOT_SUPPORTED_ON_WEB` | The method or option is not supported yet. |
| `NULL_PRESENTER` | `signIn()` was called during server rendering. |
| `INVALID_ID_TOKEN` | Google's response could not be read. |
| `REVOKE_FAILED` | Google refused to revoke access. |

### Verifying the token

Send `idToken` to your backend over HTTPS. Check its signature, `aud` (your web client ID), `iss` and `exp`, preferably with a [Google library](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Identify users by `sub`, not by email.

### Cross-origin headers and expo-sqlite

`expo-sqlite` on web needs `Cross-Origin-Opener-Policy: same-origin` and a `Cross-Origin-Embedder-Policy`. The opener policy cuts the link between a page and its popups, which Google's popup needs. To avoid that, this package asks Google to use the browser's own sign-in dialog (FedCM) where it exists. Other browsers fall back to the popup.

Tested in Chrome with a real Google account, completing sign-in each time:

| `Cross-Origin-Opener-Policy` | `Cross-Origin-Embedder-Policy` | Chrome |
|---|---|---|
| `same-origin-allow-popups` | not set | Works |
| `same-origin` | not set | Works |
| `same-origin` | `credentialless` (for `expo-sqlite`) | Works |

Safari and Firefox have not been tested. Where a browser falls back to the popup, expect `same-origin` to stop sign-in from finishing. If you do not need `same-origin`, use `same-origin-allow-popups`, which keeps the popup link.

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

### Adding a translator

1. Create a folder in `src/translators` whose `index` has the same exports as the package.
2. Add one entry to `src/core/registry.ts` with the package name and that folder.

A translator must do the real work in the browser, throw a clear error for anything it cannot do, and be safe to import during server rendering.

import type { User } from '@react-native-google-signin/google-signin';
import { createError } from './errors';

export interface Session {
  user: User;
  /** When the ID token expires, in milliseconds since the epoch. */
  expiresAt: number;
}

/**
 * Reads the ID token's claims so the app can display them. This does NOT verify
 * the signature: a backend must verify the token before trusting it.
 */
export function readIdToken(idToken: string): Session {
  let claims: Record<string, unknown>;
  try {
    const payload = idToken.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (character) => character.charCodeAt(0));
    claims = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // The token itself must never reach an error message or a log.
    throw createError('INVALID_ID_TOKEN', 'Google returned an ID token that could not be read.');
  }

  const { sub, email, exp } = claims;
  if (typeof sub !== 'string' || typeof email !== 'string' || typeof exp !== 'number') {
    throw createError('INVALID_ID_TOKEN', 'The ID token from Google is missing the user ID, email or expiry.');
  }

  const text = (value: unknown) => (typeof value === 'string' ? value : null);
  return {
    expiresAt: exp * 1000,
    user: {
      user: {
        id: sub,
        email,
        name: text(claims.name),
        givenName: text(claims.given_name),
        familyName: text(claims.family_name),
        photo: text(claims.picture),
      },
      scopes: ['openid', 'email', 'profile'],
      idToken,
      // Null in the package too unless offlineAccess is on, which signIn() rejects.
      serverAuthCode: null,
    },
  };
}

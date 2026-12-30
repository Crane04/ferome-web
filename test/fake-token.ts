/** An unsigned token with Google's claim names. For tests only. */
export function fakeIdToken(overrides: Record<string, unknown> = {}): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = {
    iss: 'https://accounts.google.com',
    sub: '1234567890',
    email: 'zoe@example.com',
    name: 'Zoë Müller',
    given_name: 'Zoë',
    family_name: 'Müller',
    picture: 'https://example.com/zoe.png',
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
  return `${encode({ alg: 'none' })}.${encode(claims)}.test`;
}

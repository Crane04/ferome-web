// Runs in Node, where there is no window or document, like server rendering.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as translator from '../../src/translators/google-signin';

const require = createRequire(import.meta.url);
const packageDir = path.dirname(require.resolve('@react-native-google-signin/google-signin/package.json'));

/** Runtime export names, read from the installed package's own entry files. */
function packageExports(): string[] {
  const read = (file: string) => readFileSync(path.join(packageDir, 'src', file), 'utf8');
  const named = [...read('index.ts').matchAll(/export \{([^}]*)\}/g)]
    .flatMap((match) => match[1]!.split(','))
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith('type '));
  const helpers = [...read('functions.ts').matchAll(/export (?:const|function) (\w+)/g)].map((match) => match[1]!);
  return [...named, ...helpers].sort();
}

describe('package shape', () => {
  it('has the same runtime exports as the installed package', () => {
    expect(packageExports()).toContain('GoogleSignin');
    expect(Object.keys(translator).sort()).toEqual(packageExports());
  });

  it('imports and renders on the server', async () => {
    expect(typeof document).toBe('undefined');
    const { GoogleSignin, GoogleSigninButton } = translator;
    GoogleSignin.configure({ webClientId: 'test' });
    expect(GoogleSignin.getCurrentUser()).toBeNull();
    expect(renderToString(createElement(GoogleSigninButton, { size: GoogleSigninButton.Size.Wide }))).toContain(
      'Sign in with Google',
    );
    await expect(GoogleSignin.signIn()).rejects.toMatchObject({ code: 'NULL_PRESENTER' });
  });
});

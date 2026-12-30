import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { outputDir } from './setup';

const TRANSLATOR = 'accounts.google.com/gsi/client';
const NATIVE_MODULE = 'RNGoogleSignin';
const FREE_WEB_STUB = 'Web support is only available to sponsors';

function bundle(name: string): string {
  const files = readdirSync(outputDir(name), { recursive: true, encoding: 'utf8' });
  const scripts = files.filter((file) => /\.(js|hbc)$/.test(file));
  expect(scripts.length).toBeGreaterThan(0);
  return scripts.map((file) => readFileSync(path.join(outputDir(name), file), 'utf8')).join('\n');
}

describe('exported bundles', () => {
  it('web uses the translator instead of the package', () => {
    const code = bundle('web');
    expect(code).toContain(TRANSLATOR);
    expect(code).not.toContain(FREE_WEB_STUB);
  });

  it('web without withFerome gets the package’s own stub', () => {
    const code = bundle('web-without-ferome');
    expect(code).not.toContain(TRANSLATOR);
    expect(code).toContain(FREE_WEB_STUB);
  });

  it.each(['ios', 'android'])('%s uses the real package', (platform) => {
    const code = bundle(platform);
    expect(code).toContain(NATIVE_MODULE);
    expect(code).not.toContain(TRANSLATOR);
    expect(code).not.toContain('@ferome/web');
  });
});

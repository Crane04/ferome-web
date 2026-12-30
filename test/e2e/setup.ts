import { execFile } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';

const root = path.join(__dirname, '../..');
const run = promisify(execFile);
const expoCli = createRequire(import.meta.url).resolve('expo/bin/cli');

export const outputDir = (name: string) => path.join(root, '.test-output', name);

/** Exports the real example app the way a user would. */
async function exportExample(name: string, platform: string, env: Record<string, string> = {}) {
  const cache = path.join(root, '.test-output/cache', name);
  rmSync(outputDir(name), { recursive: true, force: true });
  mkdirSync(cache, { recursive: true });
  await run(
    process.execPath,
    [expoCli, 'export', '--platform', platform, '--output-dir', outputDir(name), '--no-bytecode', '--no-minify', '--max-workers', '2'],
    {
      cwd: path.join(root, 'example'),
      maxBuffer: 1024 * 1024 * 20,
      env: {
        ...process.env,
        // A separate cache keeps the test client ID out of the developer's own builds.
        TMPDIR: cache,
        NODE_ENV: 'production',
        CI: '1',
        EXPO_NO_TELEMETRY: '1',
        EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'test.apps.googleusercontent.com',
        ...env,
      },
    },
  );
}

export default async function setup() {
  await Promise.all([
    exportExample('web', 'web'),
    exportExample('web-without-ferome', 'web', {
      EXPO_OVERRIDE_METRO_CONFIG: path.join(__dirname, 'metro.without-ferome.js'),
    }),
    exportExample('ios', 'ios'),
    exportExample('android', 'android'),
  ]);
}

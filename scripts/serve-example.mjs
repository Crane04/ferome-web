// Serves the exported example with cross-origin headers, to try sign-in under them.
// Usage: npm run example:headers -- [opener-policy] [embedder-policy]
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { serve } from './static-server.mjs';

const [openerPolicy, embedderPolicy] = process.argv.slice(2);
const example = path.join(import.meta.dirname, '../example');
const expoCli = createRequire(import.meta.url).resolve('expo/bin/cli');

const result = spawnSync(process.execPath, [expoCli, 'export', '--platform', 'web'], { cwd: example, stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);

const headers = {
  ...(openerPolicy && { 'Cross-Origin-Opener-Policy': openerPolicy }),
  ...(embedderPolicy && { 'Cross-Origin-Embedder-Policy': embedderPolicy }),
};
const { port } = await serve(path.join(example, 'dist'), { port: 8081, headers });
console.log(`http://localhost:${port}`, headers);

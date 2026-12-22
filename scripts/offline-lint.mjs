// Offline equivalent of `forge lint` for an app that is not registered yet.
// `forge lint` first asks Atlassian whether the logged-in user owns app.id and stops with
// "Your app could not be found" for a placeholder id. This runs the same two engines the CLI
// runs after that check: the manifest schema validator (@forge/manifest) and the source linter
// (@forge/lint, client-side mode) from the installed Forge CLI.
// Usage: node scripts/offline-lint.mjs [manifest.yml]   (FORGE_CLI_DIR overrides the CLI location)

import fs from 'node:fs';
import path from 'node:path';
const base = (process.env.FORGE_CLI_DIR || '/opt/homebrew/lib/node_modules/@forge/cli') + '/node_modules/@forge';
const { validate } = await import(base + '/manifest/out/index.js');
const lintMod = await import(base + '/lint/out/index.js');
const res = await validate(false, process.argv[2] || 'manifest.yml');
console.log('manifest valid:', res.success, JSON.stringify((res.errors||[]).map((e) => e.message)));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk('src').filter((f) => /\.(js|jsx|ts|tsx|mjs)$/.test(f));
const logger = { info: console.log, warn: console.log, error: console.log, debug() {}, trace() {} };
const statsig = new Proxy({ getDeprecatedRuntimes: async () => [] }, { get: (t, k) => t[k] ?? (async () => false) });
const results = await lintMod.lint(files, res.manifestObject.typedContent || res.manifestObject, 'development', logger, statsig, { linter: { mode: 'client-side' } });
lintMod.reportLintResults(logger, results);
const c = lintMod.problemCount(results);
console.log('files', files.length, JSON.stringify(c));
process.exit(c.errors ? 1 : 0);

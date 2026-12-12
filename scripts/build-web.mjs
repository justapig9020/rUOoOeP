import { spawnSync } from 'node:child_process';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const result = spawnSync('wasm-pack', ['build', '--release', '--target', 'web', '--out-dir', 'web/pkg', '--locked'], { cwd: root, stdio: 'inherit' });
if (result.error) console.error('Install wasm-pack first: cargo install wasm-pack --version 0.14.0 --locked');
if (result.error || result.status !== 0) process.exit(result.status || 1);
await rm(new URL('../dist/', import.meta.url), { recursive: true, force: true });
await mkdir(new URL('../dist/pkg/', import.meta.url), { recursive: true });
for (const name of ['index.html', 'styles.css', 'app.js', 'examples.js', 'i18n.js', 'favicon.svg']) {
  await cp(new URL(`../web/${name}`, import.meta.url), new URL(`../dist/${name}`, import.meta.url));
}
await mkdir(new URL('../dist/en/', import.meta.url), { recursive: true });
await cp(new URL('../web/en/index.html', import.meta.url), new URL('../dist/en/index.html', import.meta.url));
for (const name of ['advanced_pipeline.js', 'advanced_pipeline_bg.wasm', 'package.json']) {
  await cp(new URL(`../web/pkg/${name}`, import.meta.url), new URL(`../dist/pkg/${name}`, import.meta.url));
}
await writeFile(new URL('../dist/.nojekyll', import.meta.url), '');
console.log('Static site ready in dist/. Preview with npm run dev.');

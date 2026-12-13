import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('experiments/go-race');
const output = resolve('public/go-race');
mkdirSync(output, { recursive: true });
execFileSync('go', ['test', './...'], { cwd: source, stdio: 'inherit' });
execFileSync('go', ['build', '-trimpath', '-ldflags=-s -w', '-o', resolve(output, 'race.wasm'), '.'], {
  cwd: source, stdio: 'inherit', env: { ...process.env, GOOS: 'js', GOARCH: 'wasm', CGO_ENABLED: '0' }
});
const root = execFileSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).trim();
const runtime = [resolve(root, 'lib/wasm/wasm_exec.js'), resolve(root, 'misc/wasm/wasm_exec.js')].find(existsSync);
if (!runtime) throw new Error('Go WebAssembly runtime not found');
copyFileSync(runtime, resolve(output, 'wasm_exec.js'));

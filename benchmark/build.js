// Builds the Phase 0 benchmark (doc/feature/part-renderer.md): one runtime
// bundle per variant (src/fez-core.js with benchmark/instrument.js transforms)
// and the case components through the bundler plugin's compiler.
//
//   bun benchmark/build.js   -> tmp/bench/

import * as esbuild from 'esbuild';
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { compileFileToModule } from '../src/fez/compile-module.js';
import { FILES, transform } from './instrument.js';

const ROOT = resolve(import.meta.dir, '..');
export const OUT = join(ROOT, 'tmp/bench');

export const VARIANTS = {
  stock: ['cpu'],
  profiled: ['cpu', 'profiled', 'mount'],
};

const transformPlugin = (features) => ({
  name: 'bench-transform',
  setup(build) {
    const files = new Set(FILES.map((file) => join(ROOT, file)));
    build.onLoad({ filter: /\.js$/ }, (args) => {
      if (!files.has(args.path)) {
        return null;
      }
      const source = readFileSync(args.path, 'utf8');
      return { contents: transform(relative(ROOT, args.path), source, features), loader: 'js' };
    });
  },
});

export async function buildRuntime(name, features, { entry = 'src/fez-core.js', outfile } = {}) {
  await esbuild.build({
    entryPoints: [join(ROOT, entry)],
    outfile: outfile || join(OUT, `runtime-${name}.js`),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    logLevel: 'error',
    plugins: [transformPlugin(features)],
  });
}

export async function buildAll() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'cases'), { recursive: true });
  for (const [name, features] of Object.entries(VARIANTS)) {
    await buildRuntime(name, features);
  }
  const casesDir = join(import.meta.dir, 'cases');
  for (const file of readdirSync(casesDir).filter((f) => f.endsWith('.fez'))) {
    const path = join(casesDir, file);
    const code = compileFileToModule(path, readFileSync(path, 'utf8'));
    writeFileSync(join(OUT, 'cases', file.replace(/\.fez$/, '.js')), code);
  }
  const commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  const dirty = execSync('git status --porcelain -- src', { cwd: ROOT }).toString().trim() !== '';
  return { commit: dirty ? `${commit}+dirty` : commit };
}

if (import.meta.main) {
  const info = await buildAll();
  console.log(`built ${Object.keys(VARIANTS).join(', ')} at ${info.commit} into ${relative(ROOT, OUT)}`);
}

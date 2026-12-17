import { test, expect } from 'bun:test';
import * as esbuild from 'esbuild';

// The core entry is the runtime of precompiled apps: an import that pulls the
// compiler or an addon back into it silently doubles their bundle.
test('the core bundle holds no compiler, pjax, Fez.$ or dev tools code', async () => {
  const result = await esbuild.build({
    entryPoints: ['./src/fez-core.js'],
    bundle: true,
    format: 'esm',
    write: false,
    metafile: true,
  });
  const inputs = Object.keys(Object.values(result.metafile.outputs)[0].inputs);
  const addonCode = inputs.filter((file) =>
    /\/(compile|defaults-compiler)\.js$|\/lib\/(template|template-compiler|template-compiler-lib|slim|source-parser|close-custom-tags|dollar|url)\.js$|\/pjax\/|\/utils\/(dump|highlight_all)\.js$/.test(
      file,
    ),
  );
  expect(addonCode).toEqual([]);
});

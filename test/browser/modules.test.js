/**
 * Browser tests for the lean ES module build (dist/modules): the core runtime
 * runs precompiled components without the compiler, pjax, Fez.$ or the dev
 * tools, and each addon attaches to the same Fez through the shared chunk.
 * The precompiled component also drives this.task() through real renders.
 *
 * Run: bun test test/browser/modules.test.js (after `bun run build`)
 */

import { test, expect, setDefaultTimeout, beforeAll, afterAll } from 'bun:test';
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';
import { compileFileToModule } from '../../src/fez/compile-module.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODULES = join(__dirname, '../../dist/modules');

setDefaultTimeout(30000);

// the user loads slowly (id 2) or fast; an abort rejects with the signal reason
const component = compileFileToModule(
  'x-lean.fez',
  `<script>
  class {
    init() {
      this.state.id = 1
      this.state.aborted = []
      this.task('user', ([id], { signal }) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve('user ' + id), id === 2 ? 300 : 20)
        signal.addEventListener('abort', () => {
          clearTimeout(timer)
          this.state.aborted.push(id)
          reject(signal.reason)
        })
      }), () => [this.state.id])
    }
    next() { this.state.id++ }
  }
</script>
<button class="next" onclick="fez.next()">next</button>
<p class="out">{#await state.user}loading{:then user}{user}{:catch error}{error.name}{/await}</p>`,
);

// a parent whose template has no fez:this, around a child whose template has
// one: each component scans only for the directives its own template produces
const flags = compileFileToModule(
  'x-flags.fez',
  `<xmp fez="x-flags">
<script>
  class {
    init() { this.state.off = false }
  }
</script>
<button class="quoted" disabled="{state.off}">b</button><x-flag-child></x-flag-child>
</xmp>
<xmp fez="x-flag-child">
<script>
  class {}
</script>
<i class="ref" fez:this="ref">c</i>
</xmp>`,
);

const PAGE = `<!DOCTYPE html>
<html><head><title>modules</title></head>
<body>
  <x-lean></x-lean>
  <x-flags></x-flags>
  <script type="module">
    import 'https://fez.test/modules/core.js';
    import 'https://fez.test/x-lean.js';
    import 'https://fez.test/x-flags.js';
  </script>
</body></html>`;

let browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

async function createPage() {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://fez.test/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') {
      return route.fulfill({ contentType: 'text/html', body: PAGE });
    }
    const body =
      pathname === '/x-lean.js'
        ? component
        : pathname === '/x-flags.js'
          ? flags
          : readFileSync(join(MODULES, pathname.replace('/modules/', '')), 'utf-8');
    return route.fulfill({ contentType: 'text/javascript', body });
  });
  await page.goto('https://fez.test/');
  await page.waitForFunction(() => document.querySelector('.out')?.textContent === 'user 1');
  page._context = context;
  return page;
}

test('core runs precompiled components without the addons', async () => {
  const page = await createPage();
  try {
    const result = await page.evaluate(() => {
      const errors = [];
      Fez.onError = (kind, message) => errors.push(`${kind}: ${message}`);
      Fez.compile('x-runtime', '<p>hi</p>');
      return {
        missing: [Fez.pjax, Fez.load, Fez.url, Fez.$, Fez.dev].map((v) => typeof v),
        errors,
      };
    });
    expect(result.missing).toEqual(Array(5).fill('undefined'));
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('Fez.compile needs the runtime compiler');
  } finally {
    await page._context.close();
  }
});

test('precompiled templates skip only the directive scans they cannot need', async () => {
  const page = await createPage();
  try {
    const result = await page.evaluate(() => ({
      directives: [...Fez.index['x-flags'].class.fezDirectives],
      disabled: document.querySelector('.quoted').hasAttribute('disabled'),
      ref: Fez('x-flag-child').state.ref?.className,
    }));
    expect(result).toEqual({ directives: ['boolean'], disabled: false, ref: 'ref' });
  } finally {
    await page._context.close();
  }
});

test('addons attach to the core Fez', async () => {
  const page = await createPage();
  try {
    const result = await page.evaluate(async () => {
      const core = window.Fez;
      await import('https://fez.test/modules/pjax.js');
      await import('https://fez.test/modules/dollar.js');
      await import('https://fez.test/modules/dev.js');
      await import('https://fez.test/modules/compiler.js');
      Fez('x-runtime', class {
        HTML = '<b class="runtime">{1 + 1}</b>';
      });
      document.body.insertAdjacentHTML('beforeend', '<x-runtime></x-runtime>');
      return {
        same: window.Fez === core,
        types: [Fez.pjax, Fez.load, Fez.url, Fez.dev.dump].map((v) => typeof v),
        buttons: Fez('x-lean').$root.find('.next').length,
      };
    });
    expect(result).toEqual({
      same: true,
      types: ['function', 'function', 'function', 'function'],
      buttons: 1,
    });
    await page.waitForFunction(() => document.querySelector('.runtime')?.textContent === '2');
  } finally {
    await page._context.close();
  }
});

test('task reruns when a deps-only state key changes and drops the superseded run', async () => {
  const page = await createPage();
  try {
    // id 2 is slow; id 3 supersedes it before it settles
    await page.click('.next');
    await page.waitForFunction(() => document.querySelector('.out').textContent === 'loading');
    await page.click('.next');
    await page.waitForFunction(() => document.querySelector('.out').textContent === 'user 3');
    // past the slow run's timer: its result never lands
    await page.waitForTimeout(400);
    expect(await page.textContent('.out')).toBe('user 3');
    expect(await page.evaluate(() => Fez('x-lean').state.aborted)).toEqual([2]);
  } finally {
    await page._context.close();
  }
});

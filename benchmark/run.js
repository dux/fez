// Phase 0 benchmark runner (doc/feature/part-renderer.md).
//
//   bun run build && bun benchmark/run.js [--loads 5] [--samples 20] [--warmup 5]
//       [--cases bench-one-cell,...] [--variants stock,a1235,proto,...] [--throttle 4]
//       [--profiled] [--browser chromium|webkit] [--out tmp/part-renderer-bench.json]
//
// Every case runs in fresh page loads; variants are interleaved within a load
// round. Timing comparisons use the plain variants; --profiled runs the
// profiled build for the phase split only.

import { chromium, webkit } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { buildAll, OUT } from './build.js';

const ROOT = resolve(import.meta.dir, '..');

// [measured action, untimed method run after each sample, untimed method run before it]
export const CASES = {
  'bench-one-cell': { actions: [['cell']], proto: true, vanilla: true },
  'bench-reorder': { actions: [['swap'], ['reverse'], ['remove', 'reset']], proto: true, vanilla: true },
  'bench-reorder-flip': { actions: [['swap'], ['reverse'], ['interrupt']] },
  'bench-form': { actions: [['input'], ['bound'], ['unrelated'], ['reset']] },
  'bench-rows': { actions: [['primitive'], ['replace'], ['inplace'], ['unrelated'], ['slot'], ['append', 'reset']] },
  'bench-rows-cb': { actions: [['unrelated']] },
  'bench-toggles': { actions: [['open', 'act_close'], ['close', null, 'act_open']] },
  'bench-skip': { actions: [['unread'], ['refresh'], ['back'], ['handlers'], ['prop']], repeat: 10, proto: true },
  'bench-small': { actions: [['inc']], repeat: 20, proto: true, vanilla: true },
  'bench-mount': { actions: [['mount', 'act_unmount']] },
};

const FEZ_VARIANTS = ['stock'];

function args() {
  const out = { loads: 5, samples: 20, warmup: 5, throttle: 1, profiled: false, browser: 'chromium', out: 'tmp/part-renderer-bench.json' };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'profiled') {
      out.profiled = true;
      continue;
    }
    const value = argv[++i];
    out[key] = ['loads', 'samples', 'warmup', 'throttle'].includes(key) ? Number(value) : value;
  }
  out.cases = out.cases ? out.cases.split(',') : Object.keys(CASES);
  out.variants = out.variants?.split(',');
  return out;
}

function variantsFor(name, opts) {
  if (opts.profiled) {
    return ['profiled'];
  }
  const spec = CASES[name];
  const all = [...FEZ_VARIANTS, ...(spec.proto ? ['proto'] : []), ...(spec.vanilla ? ['vanilla'] : [])];
  return opts.variants ? all.filter((v) => opts.variants.includes(v)) : all;
}

function page(name, variant) {
  const imports =
    variant === 'vanilla'
      ? ["import '/proto/vanilla.js';"]
      : variant === 'proto'
        ? ["import '/runtime-stock.js';", "import '/proto/cases.js';"]
        : [`import '/runtime-${variant}.js';`, `import '/cases/${name}.js';`];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${name} ${variant}</title>
<script src="/profile.js"></script></head>
<body><div id="app"></div>
<script type="module">${imports.join('\n')}
window.benchReady = true;</script></body></html>`;
}

// cross-origin isolated pages get a 5us performance.now() instead of 100us
const ISOLATED = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

async function route(context, name, variant) {
  await context.route('https://bench.test/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/') {
      return r.fulfill({ contentType: 'text/html', headers: ISOLATED, body: page(name, variant) });
    }
    const file =
      path === '/profile.js'
        ? join(import.meta.dir, 'profile.js')
        : path.startsWith('/proto/')
          ? join(import.meta.dir, path)
          : join(OUT, path);
    return r.fulfill({ contentType: 'text/javascript', headers: ISOLATED, body: readFileSync(file, 'utf8') });
  });
}

// One page load of one case and variant: mounts, heap, then the actions
async function runLoad(browser, name, variant, opts, { heap }) {
  const context = await browser.newContext();
  await route(context, name, variant);
  const pg = await context.newPage();
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const cdp = opts.browser === 'chromium' ? await context.newCDPSession(pg) : null;
  if (cdp && opts.throttle > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle });
  }
  await pg.goto('https://bench.test/');
  await pg.waitForFunction(() => window.benchReady === true);
  if (!(await pg.evaluate(() => window.crossOriginIsolated))) {
    throw new Error('benchmark page is not cross-origin isolated: timer resolution would be 100us');
  }

  const spec = CASES[name];
  const result = { mount: {}, actions: {}, errors };

  const usedHeap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize;
  };

  if (heap && cdp) {
    const before = await usedHeap();
    await pg.evaluate(async (tag) => {
      const app = document.getElementById('app');
      for (let i = 0; i < 10; i++) {
        app.innerHTML = `<${tag}></${tag}>`;
        await __fezBench.settle();
        app.innerHTML = '';
        await __fezBench.settle();
      }
      window.benchCase = null;
    }, name);
    result.mount.retainedKb = ((await usedHeap()) - before) / 1024;
  }

  // cold mount (first in this page when no heap cycles ran), warm mount, teardown
  Object.assign(
    result.mount,
    await pg.evaluate(async (tag) => {
      const app = document.getElementById('app');
      const mount = () => __fezBench.measure(() => (app.innerHTML = `<${tag}></${tag}>`));
      const first = await mount();
      __fezBench.reset();
      let t = performance.now();
      app.innerHTML = '';
      const removeSync = performance.now() - t;
      await new Promise((r) => setTimeout(r, 0));
      const teardown = { sync: removeSync, destroy: __fezBench.counters.teardown };
      await __fezBench.settle();
      const warm = await mount();
      return { first: first.cpu, warm: warm.cpu, firstPhases: first.phases, teardown };
    }, name),
  );

  for (const [action, reset, before] of spec.actions) {
    const samples = await pg.evaluate(
      async ({ action, reset, before, warmup, samples, repeat }) => {
        const run = async () => {
          if (before) {
            window.benchCase[before]();
            await __fezBench.settle();
            __fezBench.reset();
          }
          return window.benchCase[`act_${action}`]();
        };
        const out = [];
        for (let i = 0; i < warmup + samples; i++) {
          const sample = await __fezBench.measure(run, repeat);
          if (reset) {
            window.benchCase[reset]();
            await __fezBench.settle();
          }
          if (i >= warmup) {
            out.push(sample);
          }
        }
        return out;
      },
      { action, reset, before, warmup: opts.warmup, samples: opts.samples, repeat: spec.repeat || 1 },
    );
    result.actions[action] = samples;
  }

  // a DOM fingerprint, so variants can be checked for the same output
  result.html = await pg.evaluate(() =>
    document.getElementById('app').innerText.replace(/\s+/g, ' ').slice(0, 2000),
  );
  await context.close();
  return result;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};

export function summarize(raw) {
  const summary = {};
  for (const [name, byVariant] of Object.entries(raw)) {
    summary[name] = {};
    for (const [variant, loads] of Object.entries(byVariant)) {
      const actions = {};
      for (const action of Object.keys(loads[0].actions)) {
        const samples = loads.flatMap((load) => load.actions[action]);
        const cpu = samples.map((s) => s.cpu);
        const phases = {};
        for (const phase of new Set(samples.flatMap((s) => Object.keys(s.phases)))) {
          phases[phase] = median(samples.map((s) => s.phases[phase] || 0));
        }
        actions[action] = {
          cpu: median(cpu),
          q1: quantile(cpu, 0.25),
          q3: quantile(cpu, 0.75),
          renders: median(samples.map((s) => s.renders)),
          frames: median(samples.map((s) => s.frames)),
          phases,
          phaseSum: median(samples.map((s) => Object.values(s.phases).reduce((a, b) => a + b, 0))),
        };
      }
      summary[name][variant] = {
        actions,
        mount: {
          // cold: the first mount of a page that ran no heap cycles before it
          first: median((loads.length > 1 ? loads.slice(1) : loads).map((l) => l.mount.first)),
          warm: median(loads.map((l) => l.mount.warm)),
          teardown: median(loads.map((l) => l.mount.teardown.sync + l.mount.teardown.destroy)),
          retainedKb: loads[0].mount.retainedKb,
          firstPhases: loads[loads.length - 1].mount.firstPhases,
        },
        errors: [...new Set(loads.flatMap((l) => l.errors))],
        html: loads[0].html,
      };
    }
  }
  return summary;
}

if (import.meta.main) {
  const opts = args();
  const build = await buildAll();
  const browser = await (opts.browser === 'webkit' ? webkit : chromium).launch();
  const raw = {};
  const started = Date.now();
  for (let load = 0; load < opts.loads; load++) {
    for (const name of opts.cases) {
      // rotate the variant order per round, so none always runs first
      const variants = variantsFor(name, opts);
      const order = variants.map((_, i) => variants[(i + load) % variants.length]);
      for (const variant of order) {
        const result = await runLoad(browser, name, variant, opts, { heap: load === 0 });
        ((raw[name] ||= {})[variant] ||= []).push(result);
        if (result.errors.length) {
          console.error(`${name} ${variant}: ${result.errors.join(' | ')}`);
        }
      }
    }
    console.log(`round ${load + 1}/${opts.loads} done (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  }
  await browser.close();
  const output = { build, opts, summary: summarize(raw), raw };
  const outFile = join(ROOT, opts.out);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(output, null, 2));
  console.log(`wrote ${opts.out}`);
}

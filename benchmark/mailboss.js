// Phase 0 mail-boss sample (doc/feature/part-renderer.md): build mail-boss's web
// app against the profiled fez core, drive a scripted session in the running
// app (http://lvh.me:3125, API calls go to it), and report render CPU per
// component with its phase split and parts eligibility.
//
//   bun benchmark/mailboss.js --cookies <file> [--mb ~/dev/rust/mail-boss] [--out tmp/part-renderer-mailboss.json]
//
// --cookies: a JSON array of Playwright cookies of a signed-in browser (its
// lvh.me cookies are used), e.g. exported from a dev-browser page.

import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { homedir } from 'node:os';
import { buildRuntime } from './build.js';
import { extractFezDefinitions, parseFezSource } from '../src/fez/lib/source-parser.js';

const ROOT = resolve(import.meta.dir, '..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : fallback);
const MB = resolve(opt('mb', join(homedir(), 'dev/rust/mail-boss')));
const OUT_FILE = join(ROOT, opt('out', 'tmp/part-renderer-mailboss.json'));
const ORIGIN = 'http://lvh.me:3125';
const WORK = join(ROOT, 'tmp/mb-bench');

// --- build mail-boss against the profiled core ------------------------------
function buildApp() {
  rmSync(WORK, { recursive: true, force: true });
  const web = join(WORK, 'web');
  mkdirSync(web, { recursive: true });
  execSync(`rsync -a --exclude node_modules --exclude dist --exclude vendor ${MB}/web/ ${web}/`);
  symlinkSync(join(MB, 'doc'), join(WORK, 'doc'));
  // node_modules: mail-boss's own, with @dinoreic/fez replaced by a package
  // whose ./core is the profiled build and ./plugin this checkout's plugin
  mkdirSync(join(web, 'node_modules/@dinoreic'), { recursive: true });
  for (const entry of readdirSync(join(MB, 'web/node_modules'))) {
    if (entry !== '@dinoreic') {
      symlinkSync(join(MB, 'web/node_modules', entry), join(web, 'node_modules', entry));
    }
  }
  const pkg = join(web, 'node_modules/@dinoreic/fez');
  mkdirSync(pkg);
  writeFileSync(
    join(pkg, 'package.json'),
    JSON.stringify({ name: '@dinoreic/fez', type: 'module', exports: { './core': './core.js', './plugin': './plugin.js' } }),
  );
  writeFileSync(join(pkg, 'plugin.js'), `export { default } from ${JSON.stringify(join(ROOT, 'src/fez/plugin.js'))};\n`);
  return { web, pkg };
}

// --- eligibility per component, from the .fez sources ------------------------
function templates(dir) {
  const out = {};
  const walk = (d) => {
    for (const entry of readdirSync(d)) {
      const path = join(d, entry);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (entry.endsWith('.fez')) {
        const source = readFileSync(path, 'utf8');
        const { definitions } = extractFezDefinitions(source);
        const units = definitions.length ? definitions : [{ name: basename(path, '.fez'), source }];
        for (const unit of units) {
          out[unit.name] = { file: relative(dir, path), html: parseFezSource(unit.source).html || '' };
        }
      }
    }
  };
  walk(dir);
  return out;
}

// the first phase of doc/feature/part-renderer.md that could render the template
export function eligibility(html) {
  if (/\{@html\b/.test(html)) {
    return 'never ({@html})';
  }
  const blocks = /\{#(if|unless|each|for|key|await)\b/.test(html);
  const keep = /fez:keep|fez-keep/.test(html);
  const controls = /<(input|textarea|select)\b/i.test(html);
  const components = /<[a-z][a-z0-9]*-[a-z0-9-]+[\s/>]/.test(html);
  const slot = /<slot\b/.test(html);
  if (controls || components || slot) {
    return 'phase 4';
  }
  if (blocks || keep) {
    return 'phase 3';
  }
  return 'phase 2';
}

// --- session ----------------------------------------------------------------
async function session(page, log, beforeNavigate) {
  const go = async (url, wait = 1500) => {
    await beforeNavigate();
    await page.goto('about:blank');
    await page.goto(ORIGIN + url);
    await page.waitForTimeout(wait);
    log(url);
  };
  const hash = async (h, wait = 1200) => {
    await page.evaluate((x) => (location.hash = x), h);
    await page.waitForTimeout(wait);
    log(h);
  };

  await go('/#/inbox', 2500);
  const boxes = await page.evaluate(() =>
    (document.querySelector('.tpl-inbox-fez')?.fez?.state.boxes || []).map((b) => `#/inbox/${b.container}/${b.mailbox}`),
  );
  for (const box of boxes) {
    await hash(box, 1500);
  }
  // the longest thread in view: open the first message rows one by one
  for (let i = 0; i < 4; i++) {
    const opened = await page.evaluate((n) => {
      const rows = document.querySelectorAll('.mail-list-fez .mrow');
      const row = rows[n];
      row?.click();
      return !!row;
    }, i);
    if (!opened) {
      break;
    }
    await page.waitForTimeout(1200);
    log(`open message ${i}`);
  }
  // compose: type into the first text field
  if (boxes[0]) {
    await hash(`#/compose/${boxes[0].split('/')[2]}`, 2000);
    const field = page.locator('input[type=text], input:not([type]), textarea').first();
    if (await field.count()) {
      await field.click();
      await page.keyboard.type('Hello from the part renderer benchmark', { delay: 30 });
      log('typed in compose');
    }
  }
  await go('/#/chat', 2500);
  const chats = await page.evaluate(() => (Fez.state.get('chatContainers') || []).map((c) => `#/chat/${c.ref || c.container || c}`));
  for (const chat of chats) {
    await hash(chat, 1500);
  }
  await go('/#/calendar', 2000);
  for (const view of ['day', 'week', 'month', 'year', 'agenda', 'week']) {
    await hash(`#/calendar?view=${view}`, 1200);
  }
  await go('/admin#/', 2000);
  const orgs = await page.evaluate(() =>
    [...document.querySelectorAll('a[href*="#/org/"]')].map((a) => a.getAttribute('href').replace(/^.*#/, '#')),
  );
  if (orgs[0]) {
    await hash(orgs[0], 1500);
    const ctrs = await page.evaluate(() =>
      [...new Set([...document.querySelectorAll('a[href*="#/container/"]')].map((a) => a.getAttribute('href').replace(/^.*#/, '#').split('?')[0]))],
    );
    for (const ctr of ctrs.slice(0, 2)) {
      for (const pane of ['general', 'mailboxes', 'people', 'domains', 'rules', 'usage', 'audit']) {
        await hash(`${ctr}?pane=${pane}`, 900);
      }
    }
  }
}

if (import.meta.main) {
  const { web, pkg } = buildApp();
  await buildRuntime('mailboss', ['cpu', 'profiled', 'mount'], { outfile: join(pkg, 'core.js') });
  execSync('npx vite build --logLevel error', { cwd: web, stdio: 'inherit' });
  const dist = join(web, 'dist');
  const profile = readFileSync(join(import.meta.dir, 'profile.js'), 'utf8');

  // a page fulfilled by a route counts as public: its calls to the local server
  // would be blocked by Chrome's local network access checks
  const browser = await chromium.launch({
    args: ['--disable-features=BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,LocalNetworkAccessChecks'],
  });
  const context = await browser.newContext();
  const cookies = JSON.parse(readFileSync(opt('cookies'), 'utf8')).filter((c) => /(^|\.)lvh\.me$/.test(c.domain));
  if (!cookies.some((c) => c.name === 'mailboss_session')) {
    throw new Error('--cookies holds no mailboss_session cookie');
  }
  await context.addCookies(cookies);
  await context.route(`${ORIGIN}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const html = { '/': 'index.html', '/index.html': 'index.html', '/admin': 'admin.html', '/server-admin': 'server-admin.html' }[pathname];
    if (html) {
      // the server's page (its headers and cookies), with this build's entry tags
      const ASSET_TAGS = /<script type="module"[^>]*src="\/assets\/[^"]*"><\/script>\s*|<link rel="(?:modulepreload|stylesheet)"[^>]*href="\/assets\/[^"]*">\s*/g;
      const ours = (readFileSync(join(dist, html), 'utf8').match(ASSET_TAGS) || []).join('');
      const response = await route.fetch();
      const body = (await response.text())
        .replace(ASSET_TAGS, '')
        .replace('<head>', `<head><script>${profile}</script>`)
        .replace('</head>', `${ours}</head>`);
      return route.fulfill({ response, body });
    }
    const file = join(dist, pathname);
    if (pathname.startsWith('/assets/') && existsSync(file)) {
      const type = pathname.endsWith('.js') ? 'text/javascript' : pathname.endsWith('.css') ? 'text/css' : undefined;
      return route.fulfill({ contentType: type, body: readFileSync(file) });
    }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // counters survive navigation: each page load reports into one total
  const total = { cpu: 0, renders: 0, byName: {} };
  const collect = async () => {
    const c = await page.evaluate(() => globalThis.__fezBench?.counters).catch(() => null);
    if (!c) {
      return;
    }
    total.cpu += c.cpu;
    total.renders += c.renders;
    for (const [name, v] of Object.entries(c.byName)) {
      const t = (total.byName[name] ||= { renders: 0, cpu: 0, phases: {} });
      t.renders += v.renders;
      t.cpu += v.cpu;
      for (const [phase, ms] of Object.entries(v.phases)) {
        t.phases[phase] = (t.phases[phase] || 0) + ms;
      }
    }
    await page.evaluate(() => globalThis.__fezBench?.reset());
  };
  const steps = [];
  await session(page, (step) => steps.push(step), collect);
  await collect();
  await browser.close();

  const tpl = templates(join(MB, 'web/src/components'));
  const REMOVABLE = ['parse', 'morph', 'post', 'keys', 'hash', 'handlers', 'inputs', 'keep'];
  const components = Object.entries(total.byName)
    .map(([name, v]) => {
      const phaseTotal = Object.values(v.phases).reduce((a, b) => a + b, 0);
      const removable = REMOVABLE.reduce((sum, p) => sum + (v.phases[p] || 0), 0);
      return { name, renders: v.renders, cpu: v.cpu, phaseTotal, removable, eligibility: tpl[name] ? eligibility(tpl[name].html) : 'unknown', phases: v.phases };
    })
    .sort((a, b) => b.cpu - a.cpu);
  writeFileSync(OUT_FILE, JSON.stringify({ steps, errors, total, components }, null, 2));
  console.log(`${steps.length} steps, ${total.renders} renders, ${total.cpu.toFixed(1)} ms render CPU, ${errors.length} page errors; wrote ${relative(ROOT, OUT_FILE)}`);
}

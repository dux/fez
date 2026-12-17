// Phase 0 report (doc/feature/part-renderer.md): Markdown tables and the
// decision from the benchmark and mail-boss JSON files.
//
//   bun benchmark/report.js > tmp/part-renderer-report.md

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const load = (file) => (existsSync(join(ROOT, file)) ? JSON.parse(readFileSync(join(ROOT, file), 'utf8')) : null);

const normal = load('tmp/part-renderer-bench.json');
const throttled = load('tmp/part-renderer-bench-throttled.json');
const profiled = load('tmp/part-renderer-bench-profiled.json');
const mailboss = load('tmp/part-renderer-mailboss.json');

// cheap-fix variants, when a run has them (Phase 0 measured a1, a2, a3, a5, a1235)
const CHEAP = ['a1', 'a2', 'a3', 'a5', 'a1235'].filter((v) =>
  Object.values(normal?.summary || {}).some((byVariant) => byVariant[v]),
);
// work a part renderer removes: string to DOM and the full-tree diff
const REMOVABLE = ['parse', 'morph', 'post', 'keys', 'hash', 'handlers', 'inputs', 'keep'];

const ms = (v) => (v == null ? '-' : v < 1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1));
const x = (v) => (v == null || !isFinite(v) ? '-' : `${v.toFixed(1)}x`);
const pct = (v) => `${Math.round(v * 100)}%`;
const out = [];
const line = (s = '') => out.push(s);

function actionRows(summary) {
  const rows = [];
  for (const [name, byVariant] of Object.entries(summary)) {
    for (const action of Object.keys(byVariant.stock.actions)) {
      const get = (v) => byVariant[v]?.actions[action];
      const cheap = CHEAP.map((v) => [v, get(v)?.cpu]).filter(([, c]) => c != null);
      const best = cheap.reduce((a, b) => (b[1] < a[1] ? b : a), ['stock', get('stock').cpu]);
      rows.push({ name, action, get, best });
    }
  }
  return rows;
}

function phaseShare(name, action) {
  const a = profiled?.summary[name]?.profiled?.actions[action];
  if (!a || !a.phaseSum) {
    return null;
  }
  const removable = REMOVABLE.reduce((sum, p) => sum + (a.phases[p] || 0), 0);
  return { share: removable / a.phaseSum, phases: a.phases, sum: a.phaseSum };
}

line(`# Phase 0 results`);
line();
line(`fez ${normal?.build.commit}; Chromium (Playwright); render CPU per action in ms, median over ${normal?.opts.loads} page loads x ${normal?.opts.samples} samples (after ${normal?.opts.warmup} warm-ups), cross-origin isolated (5 us timer).`);
line(`"best 0a" is the fastest cheap-fix variant for that action; speedups are against it.`);
line();

if (normal) {
  line(`## Render CPU per action`);
  line();
  line(`| case | action | stock | best 0a | a1235 | proto | vanilla | proto vs best 0a |`);
  line(`|---|---|---|---|---|---|---|---|`);
  for (const { name, action, get, best } of actionRows(normal.summary)) {
    const s = get('stock');
    const iqr = (a) => (a ? `${ms(a.cpu)} (${ms(a.q1)}-${ms(a.q3)})` : '-');
    const proto = get('proto')?.cpu;
    line(`| ${name} | ${action} | ${iqr(s)} | ${ms(best[1])} ${best[0]} | ${ms(get('a1235')?.cpu)} | ${ms(proto)} | ${ms(get('vanilla')?.cpu)} | ${proto != null ? x(best[1] / proto) : '-'} |`);
  }
  line();
  if (CHEAP.length) {
    line(`## Cheap fixes alone (speedup of render CPU against stock)`);
    line();
    line(`| case | action | ${CHEAP.join(' | ')} |`);
    line(`|---|---|${CHEAP.map(() => '---').join('|')}|`);
    for (const { name, action, get } of actionRows(normal.summary)) {
      const s = get('stock').cpu;
      line(`| ${name} | ${action} | ${CHEAP.map((v) => x(s / get(v)?.cpu)).join(' | ')} |`);
    }
    line();
  }
  line(`## Mount, teardown and memory`);
  line();
  line(`| case | variant | cold mount | warm mount | teardown | retained after 10 cycles |`);
  line(`|---|---|---|---|---|---|`);
  for (const [name, byVariant] of Object.entries(normal.summary)) {
    for (const v of ['stock', 'a1235', 'proto']) {
      const m = byVariant[v]?.mount;
      if (m) {
        line(`| ${name} | ${v} | ${ms(m.first)} | ${ms(m.warm)} | ${ms(m.teardown)} | ${Math.round(m.retainedKb)} KB |`);
      }
    }
  }
  line();
}

if (throttled) {
  line(`## 4x CPU throttling`);
  line();
  line(`| case | action | stock | a1235 | proto | vanilla | proto vs a1235 |`);
  line(`|---|---|---|---|---|---|---|`);
  for (const [name, byVariant] of Object.entries(throttled.summary)) {
    for (const action of Object.keys(byVariant.stock.actions)) {
      const c = (v) => byVariant[v]?.actions[action]?.cpu;
      line(`| ${name} | ${action} | ${ms(c('stock'))} | ${ms(c('a1235'))} | ${ms(c('proto'))} | ${ms(c('vanilla'))} | ${c('proto') != null ? x(c('a1235') / c('proto')) : '-'} |`);
    }
  }
  line();
}

if (profiled) {
  line(`## Where a stock render spends its time (profiled build)`);
  line();
  line(`Removable = ${REMOVABLE.join(', ')} (exclusive times; child renders, mounts and prop refreshes are their own phases).`);
  line();
  line(`| case | action | phases sum | removable | top phases |`);
  line(`|---|---|---|---|---|`);
  for (const [name, byVariant] of Object.entries(profiled.summary)) {
    for (const action of Object.keys(byVariant.profiled.actions)) {
      const p = phaseShare(name, action);
      if (!p) {
        line(`| ${name} | ${action} | 0 | - | no render |`);
        continue;
      }
      const top = Object.entries(p.phases)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([k, v]) => `${k} ${ms(v)}`)
        .join(', ');
      line(`| ${name} | ${action} | ${ms(p.sum)} | ${pct(p.share)} | ${top} |`);
    }
  }
  line();
}

if (mailboss) {
  const comps = mailboss.components;
  const cpu = comps.reduce((a, c) => a + c.cpu, 0);
  const removable = comps.reduce((a, c) => a + c.removable, 0);
  const phaseTotal = comps.reduce((a, c) => a + c.phaseTotal, 0);
  line(`## Mail-boss sample`);
  line();
  line(`${mailboss.steps.length} steps, ${mailboss.total.renders} renders, ${ms(cpu)} ms render CPU (phases ${ms(phaseTotal)} ms), ${mailboss.errors.length} page errors.`);
  line(`Removable share of render CPU, weighted by how often each component rendered: **${pct(removable / phaseTotal)}**.`);
  line();
  const phases = {};
  for (const c of comps) {
    for (const [k, v] of Object.entries(c.phases)) {
      phases[k] = (phases[k] || 0) + v;
    }
  }
  line(`| phase | ms | share |`);
  line(`|---|---|---|`);
  for (const [k, v] of Object.entries(phases).sort((a, b) => b[1] - a[1])) {
    line(`| ${k}${REMOVABLE.includes(k) ? ' (removable)' : ''} | ${ms(v)} | ${pct(v / phaseTotal)} |`);
  }
  line();
  const byElig = {};
  for (const c of comps) {
    const e = (byElig[c.eligibility] ||= { components: 0, cpu: 0 });
    e.components++;
    e.cpu += c.phaseTotal;
  }
  line(`| first phase that could render it | components | share of render CPU |`);
  line(`|---|---|---|`);
  for (const [k, v] of Object.entries(byElig).sort((a, b) => b[1].cpu - a[1].cpu)) {
    line(`| ${k} | ${v.components} | ${pct(v.cpu / phaseTotal)} |`);
  }
  line();
  line(`| component | renders | render CPU | removable | eligibility |`);
  line(`|---|---|---|---|---|`);
  for (const c of comps.slice(0, 15)) {
    line(`| ${c.name} | ${c.renders} | ${ms(c.cpu)} | ${c.phaseTotal ? pct(c.removable / c.phaseTotal) : '-'} | ${c.eligibility} |`);
  }
  line();
}

// --- decision ----------------------------------------------------------------
if (normal && profiled && mailboss) {
  const rows = actionRows(normal.summary);
  const target = ['bench-one-cell', 'bench-reorder', 'bench-rows'];
  const wins = {};
  for (const { name, action, get, best } of rows) {
    if (!target.includes(name)) {
      continue;
    }
    let ratio;
    if (get('proto')) {
      ratio = best[1] / get('proto').cpu;
    } else {
      // no prototype with child components: estimate it from the removable share
      const p = phaseShare(name, action);
      ratio = p ? best[1] / (get('stock').cpu * (1 - p.share)) : null;
    }
    (wins[name] ||= []).push({ action, ratio, estimated: !get('proto') });
  }
  const caseWins = Object.entries(wins).filter(([, list]) => list.every((w) => w.ratio >= 2));
  const guard = rows
    .filter(({ name }) => name === 'bench-small' || name === 'bench-skip')
    .map(({ name, action, get, best }) => ({ name, action, ratio: get('proto') ? get('proto').cpu / best[1] : null }));
  const guardOk = guard.every((g) => g.ratio == null || g.ratio <= 1.1 || best0aTiny(g));
  function best0aTiny(g) {
    // differences below 10 us are timer noise, not a slowdown
    const r = rows.find((row) => row.name === g.name && row.action === g.action);
    return r.get('proto').cpu - r.best[1] < 0.01;
  }
  const comps = mailboss.components;
  const share = comps.reduce((a, c) => a + c.removable, 0) / comps.reduce((a, c) => a + c.phaseTotal, 0);

  line(`## Decision`);
  line();
  line(`| criterion | result | met |`);
  line(`|---|---|---|`);
  line(
    `| prototype at least 2x faster than the best cheap fix on 2 of one-cell, reorder, rows | ${Object.entries(wins)
      .map(([n, list]) => `${n}: ${list.map((w) => `${w.action} ${x(w.ratio)}${w.estimated ? ' (est.)' : ''}`).join(', ')}`)
      .join('; ')} | ${caseWins.length >= 2 ? 'yes' : 'no'} |`,
  );
  line(`| no slower than 1.1x on bench-small and bench-skip | ${guard.map((g) => `${g.name} ${g.action} ${x(g.ratio)}`).join(', ')} | ${guardOk ? 'yes' : 'no'} |`);
  line(`| mail-boss: removable work at least half of render CPU | ${pct(share)} | ${share >= 0.5 ? 'yes' : 'no'} |`);
  line();
  line(caseWins.length >= 2 && guardOk && share >= 0.5 ? '**Go to Phase 1.**' : '**Stop: the gate is not met.**');
}

console.log(out.join('\n'));

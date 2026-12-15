/**
 * `<`, `>`, `<=` and `>=` inside template expressions render the same through
 * every compile path: the bundler plugin, a runtime `HTML` string, `<xmp fez>`
 * and `<template fez>`, which is read back from the DOM with `&lt;` / `&gt;`.
 *
 * Run: bun test test/browser/template-comparisons.test.js
 */

import { test, expect } from 'bun:test';
import { fezCode, useBrowser } from './browser-env.js';
import { compileFileToModule } from '../../src/fez/compile-module.js';

const { newContext } = useBrowser();

// attribute values as {expr}: the usual form, which a DOM-parsed <template> cannot hold
const BRACED = `<div class="cmp">
  <p class={state.n < 5 ? 'lt' : 'ge'} title={state.n > 1 ? 'gt' : 'le'} data-le={state.n <= 3 ? 'y' : 'n'} data-ge={state.n >= 4 ? 'y' : 'n'}>{state.n < 5 && state.n > 1 ? 'mid' : 'out'}</p>
  <button class="b1" disabled={state.n < 1}>a</button>
  <button class="b2" disabled={state.n > 1}>b</button>
  <span class:on={state.n > 2}>c</span>
  <cmp-child :big={state.n > 2} :small={state.n<1}></cmp-child>
</div>`;

// every value quoted: valid HTML, so it also survives the <template> parser
const QUOTED = `<div class="cmp">
  <p class="{state.n < 5 ? 'lt' : 'ge'}" title="{state.n > 1 ? 'gt' : 'le'}" data-le="{state.n <= 3 ? 'y' : 'n'}" data-ge="{state.n >= 4 ? 'y' : 'n'}">{state.n < 5 && state.n > 1 ? 'mid' : 'out'}</p>
  <button class="b1" disabled="{state.n < 1}">a</button>
  <button class="b2" disabled="{state.n > 1}">b</button>
  <span class:on="state.n > 2">c</span>
  <cmp-child :big="state.n > 2" :small="state.n<1"></cmp-child>
</div>`;

const CHILD = `Fez('cmp-child', class { PROPS = { big: Boolean, small: Boolean }; HTML = '<i class="child">{props.big}-{props.small}</i>' })`;
const EXPECTED = { cls: 'lt', title: 'gt', le: 'y', ge: 'n', text: 'mid', b1: false, b2: true, on: 'on', child: 'true-false' };

const source = (template) => `<script>\n  class {\n    init() { this.state.n = 3 }\n  }\n</script>\n${template}\n`;

async function renderPage(body) {
  const context = await newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  try {
    await page.setContent(`<script>${fezCode}</script><script>${CHILD}</script>${body}`);
    await page.waitForSelector('.child');
    const result = await page.evaluate(() => {
      const p = document.querySelector('.cmp p');
      return {
        cls: p.className,
        title: p.title,
        le: p.dataset.le,
        ge: p.dataset.ge,
        text: p.textContent,
        b1: document.querySelector('.b1').disabled,
        b2: document.querySelector('.b2').disabled,
        on: document.querySelector('.cmp span').className,
        child: document.querySelector('.child').textContent,
      };
    });
    return { result, errors };
  } finally {
    await context.close();
  }
}

for (const [name, template] of [['braced', BRACED], ['quoted', QUOTED]]) {
  test(`${name}: bundler plugin`, async () => {
    const module = compileFileToModule('cmp-x.fez', source(template));
    const { result, errors } = await renderPage(`<cmp-x></cmp-x><script type="module">${module}</script>`);
    expect(errors).toEqual([]);
    expect(result).toEqual(EXPECTED);
  });

  test(`${name}: runtime HTML string`, async () => {
    const define = `Fez('cmp-x', class { init() { this.state.n = 3 }; HTML = ${JSON.stringify(template)} })`;
    const { result, errors } = await renderPage(`<script>${define}</script><cmp-x></cmp-x>`);
    expect(errors).toEqual([]);
    expect(result).toEqual(EXPECTED);
  });

  test(`${name}: <xmp fez>`, async () => {
    const { result, errors } = await renderPage(`<xmp fez="cmp-x">${source(template)}</xmp><cmp-x></cmp-x>`);
    expect(errors).toEqual([]);
    expect(result).toEqual(EXPECTED);
  });
}

test('quoted: <template fez> read back from the DOM', async () => {
  const { result, errors } = await renderPage(`<template fez="cmp-x">${source(QUOTED)}</template><cmp-x></cmp-x>`);
  expect(errors).toEqual([]);
  expect(result).toEqual(EXPECTED);
});

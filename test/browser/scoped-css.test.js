/**
 * Scoped component CSS in @scope blocks: a component's rules reach its own
 * markup (slot content too, in a live slot and an unwrap slot), {@html} it
 * renders and the root of a child, never a child's own markup; a child's rules
 * never reach the slot content it was handed. Without @scope (Fez.css.scoped
 * false) the rules are plain descendant rules, as before.
 *
 * Run: bun test test/browser/scoped-css.test.js
 */

import { test, expect } from 'bun:test';
import { useBrowser } from './browser-env.js';

const { run } = useBrowser();

function setup(scoped) {
  Fez.css.scoped = scoped;
  const theme = document.createElement('style');
  theme.textContent = 'body .title { color: rgb(0, 0, 255); } body input { border-top-color: rgb(0, 0, 255); }';
  document.head.appendChild(theme);

  Fez('sc-grand', class {
    HTML = '<span class="title" id="g-internal">g</span>';
  });
  Fez('sc-child', class {
    CSS = ':fez { .title { font-weight: 700; } }';
    HTML = '<span class="title" id="c-internal">c</span><div class="body"><slot /></div>';
  });
  Fez('sc-card', class {
    HTML = '<div class="card-body"><slot unwrap /></div><span class="title" id="u-internal">u</span>';
  });
  Fez('sc-parent', class {
    CSS = ':fez { .title { color: rgb(255, 0, 0); } input { border-top-color: rgb(255, 0, 0); } .sc-child-fez { margin-left: 7px; } }';
    HTML = `<p class="title" id="own">own</p><input id="own-input">
      <sc-child>
        <span class="title" id="slot-live">live</span><input id="slot-input"><sc-grand></sc-grand>
        {#each state.items as item}<span class="title item">{item}</span>{/each}
      </sc-child>
      <sc-card><span class="title" id="slot-unwrap">unwrap</span></sc-card>
      <div>{@html state.raw}</div>`;
    init() {
      this.state.items = ['a'];
      this.state.raw = '<span class="title" id="raw-html">raw</span>';
    }
  });
  app.innerHTML = '<sc-parent></sc-parent>';
  setTimeout(() => {
    Fez('sc-parent').state.items = ['a', 'b'];
  }, 60);
}

function styles() {
  const name = (c) => ({ 'rgb(255, 0, 0)': 'red', 'rgb(0, 0, 255)': 'blue' })[c] || c;
  const style = (el) => getComputedStyle(el);
  const at = (id) => style(document.getElementById(id));
  const items = [...document.querySelectorAll('.item')];
  return {
    scoped: Fez.css.scoped,
    own: name(at('own').color),
    ownInput: name(at('own-input').borderTopColor),
    childRoot: style(document.querySelector('.sc-child-fez')).marginLeft,
    childInternal: [name(at('c-internal').color), at('c-internal').fontWeight],
    slotLive: [name(at('slot-live').color), at('slot-live').fontWeight],
    slotInput: name(at('slot-input').borderTopColor),
    grandInternal: name(at('g-internal').color),
    slotUnwrap: name(at('slot-unwrap').color),
    unwrapInternal: name(at('u-internal').color),
    rawHtml: name(at('raw-html').color),
    items: items.map((el) => name(style(el).color)),
  };
}

test('with @scope a component styles its own markup and stops at its children', async () => {
  const { result, errors } = await run(setup, styles, 250, true);
  expect(errors).toEqual([]);
  expect(result).toEqual({
    scoped: true,
    own: 'red',
    ownInput: 'red',
    childRoot: '7px',
    childInternal: ['blue', '700'],
    slotLive: ['red', '400'],
    slotInput: 'red',
    grandInternal: 'blue',
    slotUnwrap: 'red',
    unwrapInternal: 'blue',
    rawHtml: 'red',
    // the item the parent added later reached the live slot marked as its own
    items: ['red', 'red'],
  });
});

test('without @scope the rules are plain descendant rules, as before', async () => {
  const { result, errors } = await run(setup, styles, 250, false);
  expect(errors).toEqual([]);
  expect(result).toEqual({
    scoped: false,
    own: 'red',
    ownInput: 'red',
    childRoot: '7px',
    childInternal: ['red', '700'],
    slotLive: ['red', '700'],
    slotInput: 'red',
    grandInternal: 'red',
    slotUnwrap: 'red',
    unwrapInternal: 'red',
    rawHtml: 'red',
    items: ['red', 'red'],
  });
});

test('Chromium gets @scope by default', async () => {
  const { result } = await run(() => {}, () => Fez.css.scoped);
  expect(result).toBe(true);
});

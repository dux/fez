# Part renderer for precompiled templates

## Summary

Today every render builds the whole template as an HTML string, parses it with `innerHTML` into a detached node and morphs the live DOM to it (`fezRenderPass` in `./src/fez/instance.js`, `Fez.nodeMorph` in `./src/fez/lib/morph.js` and `./src/fez/lib/fez-morph.js`).
The cost of a render grows with the template size, not with what changed.
A 1000-row list with one changed cell pays for 1000 rows of string building, parsing and diffing.

Lit avoids this: a template's static HTML is parsed once into a `<template>`, each instance clones it, and a render only commits the dynamic values ("parts") that changed.

This plan gives precompiled templates (bundler plugin, `./src/fez/lib/template-precompile.js`) the same model.
The plugin already knows the full template structure at build time, so it can emit static HTML plus a list of holes instead of one template literal.
The morph stays for everything that is HTML from outside: pjax swaps, `Fez.nodeMorph`, slot content, `{@html}` and runtime-compiled templates.

## Goals

* Render cost proportional to the number of changed values for precompiled components.
* Same DOM output and the same observable behavior as the morph path for every template feature Fez supports.
* No template syntax change; existing `.fez` files compile to the new form unchanged.
* The decision to ship is made on measurements (Phase 0), not on the Lit analogy.

## Non-goals

* Runtime-compiled templates (`<script fez>`, `Fez.compile`, string `HTML`): they keep the string + morph path.
* Shadow DOM, native custom-element hosts (see `./doc/standards-plan.md`, step 7), SSR hydration.
* Replacing the morph for pjax or server HTML.

## User-facing behavior

* Nothing to change in components.
* The plugin gets an option, `fez({ parts: true })`, during rollout; it becomes the default once Phase 4 passes, and the option is removed.
* One semantic difference, to document: the morph re-syncs every node on every render, so a DOM edit made by outside code inside a component is reverted by its next render.
  The part renderer only touches nodes whose value changed, so such an edit survives (Lit behaves the same way).
  Code that must survive renders already uses `fez:keep` or a template-less controller component, so this should only affect code that relied on the revert by accident.
* `afterRender()` still runs after every render; the hash-skip (identical output means no morph) is replaced by per-part value comparison.

## Technical design

### Emitted form

`precompileTemplate` returns, next to today's `code`, a parts template:

```js
FEZ_TEMPLATE = {
  slotUnwrap, slotLive,
  parts: {
    html: '<ul><!--fez-p0--></ul><p fez-p="1">count: <!--fez-p2--></p>',
    // static shape, one entry per hole, in document order
    holes: [
      { kind: 'each', key: (item) => item.id, template: { html: '<li fez-p="0"><!--fez-p1--></li>', holes: [...] } },
      { kind: 'attr', name: 'class', strings: ['card ', ''] },
      { kind: 'text' },
    ],
    // runs in the render pass, returns the values array (nested arrays for blocks)
    values: function () { const fez = this; return [fez.state.items.map(...), [fez.state.mode], fez.state.count] },
  },
}
```

* `html` is parsed once per component class into a `<template>` (one `innerHTML` per class, not per render).
* Markers: element holes get a `fez-p` attribute (removed after the first walk), text and block holes are comment markers, so the walk needs no selectors.
* `values()` replaces the template literal: same expressions, same free-name rewriting (`rewriteFreeNames`), but it returns raw values instead of escaped strings.
  Escaping disappears for text and attributes, because they are written with `textContent` / `setAttribute`.
* A template is eligible only if every construct maps to a hole kind below; anything else (for example a tag name or attribute name built from an expression) keeps today's literal path, decided per component at build time.

### Hole kinds

| Template construct | Hole | Commit on change |
|---|---|---|
| `{expr}` in text | `text` | one text node's `data` |
| `attr={expr}`, `"a {b} c"`, `class:x`, `style:x` | `attr` | `Fez.util.htmlAttr` rules: drop on `null` / `undefined`, boolean attributes by truthiness, `class:` / `style:` merged as today |
| `value=`, `checked=`, `selected=` on form controls | `attr` + property | attribute and property, only when the template value changed (the rule `fezSaveInputValues` enforces today) |
| `:prop` on a child component | `prop` | `child.fezApplyProps` with the new value; no `fezGlobals` slot round trip |
| `:prop` on a plain element, `fez:use`, `fez:this`, `fez:bind`, `fez:class` | `element` | the post-process step for that node only (today `fezRenderPostProcess` scans the whole root) |
| `on<event>` | none | precompiled handlers are closures already (`fez-on`); loop closures bind per row instance |
| `{#if}` / `{:else if}` / `{:else}` / `{#unless}` | `branch` | keep the instance of the active branch, swap on branch change |
| `{#each}` / `{#for}` | `each` | unkeyed: by index; keyed (`(key)`): Lit `repeat` style reorder by key, rows keep their nodes and child components |
| `{#key expr}` | `branch` keyed on `String(expr)` | new instance when the key changes (fresh nodes, `fez:in` plays) |
| `{#await}` | `branch` driven by `Fez._.fezAwait` | as today: pending / then / catch branch |
| `{@html}` | `html` | `Fez.nodeMorph` into the range between its markers (external HTML keeps the morph) |
| `{@const}` / `{@block}` | none | compile-time only |
| `<slot />` | `slot` | never touched by the part renderer; the live slot is morphed by the parent, as today (`./src/fez/lib/fez-morph.js`) |

### Runtime

* New module `./src/fez/lib/part-renderer.js` in the core: `createInstance(template)` clones and walks the template once and returns part objects; `commit(instance, values)` compares each value with the last committed one and commits only differences.
* Comparison: `Object.is` for primitives; for objects read from the store, the store version (`storeVersion` in `./src/fez/lib/store-version.js`) so an in-place write (`task.done = true`) still counts as a change, the same rule `RenderSlots.valuesChanged` uses today.
* `fezRenderPass` branches: a class with `FEZ_TEMPLATE.parts` runs `values()` inside the existing render scope (read tracking, `beforeRender`, `this.fezCheckTasks()` unchanged), then `commit`, then `afterRender`.
  The first render appends the instance's fragment to `this.root`; there is no detached `newNode`, no `fezParseHtml`, no hash.
* Directives run per affected node: `fez:in` when a branch or row instance is inserted, `fez:out` before it is removed (the node stays until the outro ends, as `runTransition` does now), `fez:animate="flip"` measures the rows of an `each` part before a reorder and plays after it, `fez:animate="height"` is unchanged (it observes size).
* Child components inside a part template mount through their tag's `connectedCallback` when the instance is inserted, and are destroyed by the existing MutationObserver when it is removed.
  Prop changes reach a preserved child through `fezApplyProps`, which already re-renders on change and calls `onRefresh(props, changed)`.
* Input values: a part never rewrites an unchanged `value`, so typed text survives without `fezSaveInputValues` / `fezRestoreInputValues`.
* Errors: `values()` throwing is the template runtime error of today (`wrapRender` in `./src/fez/lib/render-wrap.js`): nothing is committed and the last DOM stays; an `onError` boundary gets it.

### What stays on the morph

* A parent re-render never morphs into a part-rendered child: a preserved child is skipped by `shouldPreserveFezComponent` and refreshed through props, as today.
* Pjax and `Fez.nodeMorph` over a page with part-rendered components: components are preserved or rebuilt by the same rules (`fez-key`, signatures), never morphed inside.
* `{@html}` content, live slot content and runtime-compiled components.

## Phases

0. Measure (gate).
   * A benchmark page in `./benchmark/` with precompiled components: 1000-row list with one cell changing, 1000-row reorder, a 200-field form while typing, a mail-boss style message list (row components with props), and a toggle-heavy settings pane.
   * Record per render: `values()` / string build, `innerHTML` parse, morph, post-process, using the full build and the core build.
   * Proceed only if parse + morph + post-process is the majority of render time on these cases and a quick prototype of the text and attribute holes shows at least a 3x gain on the one-cell update.
     Otherwise stop and record the numbers here; the cheaper fix may be targeted (for example skipping `fezRenderPostProcess` scans when no directive changed).
1. Static structure.
   * IR from `compileTemplateLiteral` (extend it to return a hole list instead of a literal when `parts` is set), `text` and `attr` holes, `part-renderer.js` with clone, walk and commit.
   * Templates with blocks keep the literal path.
2. Blocks: `branch` (`if`, `unless`, `key`, `await`) and `each` (unkeyed, keyed), nested templates.
3. Directives and components: `prop`, `element` holes, child components, slots, `fez:in` / `fez:out`, `fez:animate`, `{@html}`.
4. Parity.
   * Run every browser test (`./test/browser/*.test.js`) and the template comparison suite in both modes (a test-only switch that forces the literal path).
   * DOM snapshot parity: render every component in `./pages_src/root/fez/` and every mail-boss page in both modes and compare `innerHTML` after the same interaction script.
5. Default on: the plugin emits parts for every eligible template, the `parts` option is removed, and the docs (`./AGENTS.md`, `./README.md`, changelog) describe the external-DOM-edit difference.

## Affected files

* `./src/fez/lib/template-compiler.js`: hole IR alongside the literal output.
* `./src/fez/lib/template-precompile.js`, `./src/fez/compile-module.js`: emit `FEZ_TEMPLATE.parts`.
* `./src/fez/lib/part-renderer.js` (new), `./src/fez/instance.js` (`fezRenderPass` branch), `./src/fez/connect.js` (class setup).
* `./src/fez/lib/transitions.js`: in / out / flip hooks callable per part instance.
* `./src/fez/lib/render-slots.js`: no longer used by part-rendered components except for loop handler closures.
* Tests: `./test/part-renderer.test.js` (unit), browser parity runs, the benchmark page.

## Validation and acceptance criteria

* All existing unit and browser tests pass with parts on.
* DOM snapshot parity on all demo components and mail-boss pages (identical `innerHTML` after the scripted interactions, ignoring `fez-p` markers which never reach the live DOM).
* The Phase 0 benchmark shows at least 3x faster renders for the one-cell update and no regression above 10% on any case.
* Core build growth at most 8 KB minified; emitted module size per component measured and reported for mail-boss.

## Open questions

* Opt-in shape during rollout: a plugin option for the whole app (proposed) or per component (`META = { parts: true }`), which helps bisect a parity bug in a large app.
* Whether to keep the morph as a debug fallback after Phase 5 (a `Fez.parts = false` switch) or delete the literal path for precompiled templates entirely.
* Whether `{@html}` should morph into its range (keeps focus and child components inside it) or replace it (simpler, matches Lit's `unsafeHTML`).

## Deferred questions

* Using parts for runtime-compiled templates: possible (the compiler could build the IR in the browser), but it only pays off for apps that do not use the plugin.

## Answered decisions

* Precompiled templates only: the plugin sees the whole template, and the runtime compiler stays as it is.
* The morph remains the mechanism for HTML that comes from outside a template.
* Phase 0 is a hard gate: no implementation without numbers.

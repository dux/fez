# Part renderer for precompiled templates

Status: stopped after Phase 0 (see "Phase 0 results"); the cheap fixes that paid are next.

## Summary

Today every render builds the whole template as an HTML string, parses it with `innerHTML` into a detached node and morphs the live DOM to it (`fezRenderPass` in `./src/fez/instance.js`, `Fez.nodeMorph` in `./src/fez/lib/morph.js` and `./src/fez/lib/fez-morph.js`).
The DOM work of a render (parse, diff, post-process) grows with the template size, not with what changed.
A 1000-row list with one changed cell pays for 1000 rows of string building, parsing and diffing.

Lit avoids the DOM part of that cost: a template's static HTML is parsed once into a `<template>`, each instance clones it, and a render only commits the dynamic values ("parts") that changed.

This plan explores the same model for precompiled templates (bundler plugin, `./src/fez/lib/template-precompile.js`).
The plugin knows the template structure at build time, so it could emit static HTML plus a list of holes instead of one template literal.
The morph stays for everything that is HTML from outside: pjax swaps, `Fez.nodeMorph`, slot content, `{@html}` and runtime-compiled templates.

Holes remove parsing and most diffing, not expression evaluation: every render still evaluates every template expression through the reactive store, because read tracking works per top-level state key.
Render cost proportional to what changed would also need row-level dirty tracking, which is out of scope here (see "Deferred questions").

The plan was reviewed by gpt-6.3-astra against this repo; its findings are folded in (mainly: measure the cheap fixes first, a prototype that evaluates like production, and a measurement harness that sees every render).

## Goals

* Cut the DOM work of a render of a precompiled component (parse, diff, post-process) to the values that changed.
* Same DOM output and the same observable behavior as the morph path for every template feature Fez supports, including node identity, focus, live form properties, handler closures, lifecycle order and transitions.
* No template syntax change; existing `.fez` files compile to the new form unchanged.
* Ship only when it beats the best cheaper fix to the current renderer by a clear margin, measured (Phase 0).

## Non-goals

* Runtime-compiled templates (`<script fez>`, `Fez.compile`, string `HTML`): they keep the string + morph path.
* Shadow DOM, native custom-element hosts (see `./doc/standards-plan.md`, step 7), SSR hydration.
* Replacing the morph for pjax or server HTML.
* Skipping expression evaluation for unchanged parts (needs dirty tracking below the top-level state key).

## User-facing behavior

* Nothing to change in components.
* The plugin gets an option, `fez({ parts: true })`, during rollout; it becomes the default once the parity phase passes, and the option is removed.
* One semantic difference, to document: the morph re-syncs every node on every render, so a DOM edit made by outside code inside a component is reverted by its next render.
  The part renderer only touches nodes whose value changed, so such an edit survives (Lit behaves the same way).
  Code that must survive renders already uses `fez:keep` or a template-less controller component, so this should only affect code that relied on the revert by accident.
* `afterRender()` still runs after every render.

## Phase 0: measure before building

Phase 0 decides whether the part renderer is worth building at all.
It changes no shipped runtime code: the harness, case components, instrumented builds and prototypes live in `./benchmark/`.
A cheap fix that wins in 0a becomes its own feature, with tests, outside this plan.

### Harness

* `bun run build` is a prerequisite; the runner records the fez commit it measured.
* `./benchmark/build.js` makes two builds of the core (`src/fez-core.js` plus the case modules, through esbuild):
  * `stock`: unchanged source, for the timing comparisons.
  * `profiled`: an esbuild `onLoad` transform of `./src/fez/instance.js` and `./src/fez/lib/fez-morph.js` inserts `__fezBench.enter(phase, uid)` / `leave()` calls around each step of `fezRender` / `fezRenderPass`, and around the child mount, prop refresh and teardown calls in the differ.
    The transform matches exact anchor strings and fails the build when one is missing, so a refactor breaks the harness loudly instead of measuring nothing.
    Source-level instrumentation is used because wrapping methods from outside misses them: `fezRegisterBindMethods` binds every prototype method onto each instance at mount, the scheduler captures the bound `fezRender`, a precompiled render lives on the registered subclass (`fezHtmlFunc`, set from `FEZ_TEMPLATE` in `./src/fez/connect.js`), and live slots call the internal `nodeMorph`, not `Fez.nodeMorph`.
* Phases recorded per render: read-set setup and `beforeRender`, task deps check, template evaluation, handler rewrite (`fezParseHtml`), hash (`Fez.util.fnv1`) and the slot comparison, parse (the `innerHTML` assignment itself), key promotion, keep, input save / restore, flip measure / play, morph (excluding child work), child mount, child prop refresh (`getProps`, `fezApplyProps`, `onRefresh`), teardown, post-process, `afterRender`, and a residual bucket that must stay small.
* Every record carries the component UID, parent UID, frame number and action id.
  Times are exclusive through a synchronous enter/leave stack; the harness asserts that exclusive phases add up to the measured synchronous time of each render.
* An action is measured until the render queue is drained: child renders that `fezApplyProps` schedules for a later frame belong to the action that caused them.
  The harness waits for the expected DOM and for no pending `fezRender` ticks before the next sample.
* Primary metric: synchronous renderer CPU per action (all renders the action caused, summed).
  Secondary, reported separately: frames until settled, scheduling delay, and layout (Chromium trace of the action, not a single forced `offsetHeight` read, because flip and size animations read and write geometry inside and after the render).
* Every variant gets the same scheduling: vanilla and prototype updates also run in the next animation frame, so none wins by skipping the frame Fez waits for.
* Statistics: profiled runs give the phase split only; timing comparisons use the stock build.
  Variants are interleaved, each case runs in 5 independent page loads of 20 measured actions after 5 warm-ups, tiny actions are batched to stay well above timer resolution, and the report gives medians with an interquartile range.
* Chromium always, with a second pass at 4x CPU throttling (CDP, Chromium only); WebKit when Playwright has it, labeled separately and never throttled.
* Also measured per case: cold mount, warm mount (after the template was seen once), teardown, and retained heap after 10 mount / destroy cycles.
* Output: tables in this document and raw JSON in `./tmp/part-renderer-bench.json`.

### Cases

Each case is `./benchmark/cases/bench-<name>.fez` (component names need a dash), compiled with `compileFileToModule`, the plugin path.

| Case | Setup | Measured actions |
|---|---|---|
| `bench-one-cell` | 1000 rows of 5 cells, plain elements | change one cell's text |
| `bench-reorder` | 1000 keyed single-root rows, with and without `fez:animate="flip"` | swap two rows; reverse; remove one from the middle; interrupt a running flip |
| `bench-form` | 200 fields, each with its own state key, `value={state.f12}`, a `class:` error, some `fez:this`, some `fez:bind` | an input handler writing one field; a bound field with validation; an unrelated update while a field holds unsaved text; a programmatic reset |
| `bench-rows` | 500 row components, the mail-boss message list shape | change a primitive prop of one row; replace one row's object prop; write one row's object in place; pass a fresh callback to every row; change a parent value no row reads; change live-slot content of one row; append 50 rows (reset to 500 outside timing) |
| `bench-toggles` | 60 `{#if}` sections behind checkboxes | open one section; close it |
| `bench-skip` | a 300-node template | a write to a key the template does not read; `refresh()` with identical output; two writes that return to the original output in one frame; a handler-only change; identical HTML with a replaced `:prop` object |
| `bench-small` | a counter with 3 nodes | increment |

For each case the report also gives render counts, hash-skip hits, hash matches overridden by changed slot values, and child `getProps` / `fezApplyProps` / `onRefresh` / mount / destroy counts.

### Phase 0a: cheap fixes to the current renderer

Each fix is a benchmark-only variant, measured alone and combined, against `stock`:

1. Compile-time feature flags: the plugin records which directives a template uses (`fez:this`, `fez:use`, `fez:class`, `fez:bind`, boolean attributes, inputs), and `fezRenderPostProcess` / the input save and restore skip the scans a template cannot need.
   Slots and `{@html}` keep the conservative path.
2. Skip the inline-handler regex of `fezParseHtml` for precompiled output, which binds handlers through `fez-on`, keeping whitespace and `{@html}` behavior.
3. Hash-skip: direct comparison with the previous string against the full FNV pass, with its memory cost.
4. One traversal of the detached tree for key promotion and the directive index.
5. A fast path in the differ for keyed siblings that kept their order, before it allocates its maps and candidate lists.
6. Row-level caching: reuse the string of a keyed row whose item and store version did not change, with explicit handling of dependencies outside the item and of child refresh.

The best combination that keeps parity (the existing browser suite passes) is the baseline the part renderer must beat.

### Phase 0b: prototype

`./benchmark/proto/parts.js` implements the part model for `bench-one-cell`, `bench-reorder`, `bench-small` and `bench-skip` only:

* Hand-written hole lists for those templates, one `<template>` parse per class, clone per instance.
* Values evaluated exactly as production would: the full values array, through the same reactive store and read tracking, with the same expressions, allocations and per-hole comparisons; keyed reconciliation with Lit's `repeat` approach.
* It skips directives and child components, so it is a ceiling for those cases only.
* `vanilla` (hand-written direct DOM writes) stays a separate floor, never the comparison.

### Decision

* Go to Phase 1 when all hold:
  * the prototype is at least 2x faster than the best 0a combination in synchronous renderer CPU on at least two of `bench-one-cell`, `bench-reorder` and `bench-rows` (for `bench-rows`: estimated from the measured share of parse, diff and post-process work, since the prototype has no child components);
  * it is no slower than 1.1x on `bench-small` and on every `bench-skip` action;
  * in the mail-boss sample, the work holes remove (parse, diff, post-process) is at least half of render CPU, weighted by how often each component renders.
    Removing half of the time caps the gain at 2x, which is why the threshold is 2x, not more.
* Otherwise stop here, ship the winning 0a fixes as their own features, and record the numbers in this document.

### Mail-boss sample

* The profiled core is loaded into mail-boss before any component registers (a local build that imports it in place of `@dinoreic/fez/core`), so every instance is instrumented.
* A scripted dev-browser session on http://lvh.me:3125: open the inbox, switch mailboxes, open a long thread, type in compose, switch chat channels, flip calendar views, open admin panes.
* Output: per component, render count, render CPU and phase split; and how many templates would be eligible for parts (see Phase 1) together with their share of render CPU.

## Phase 0 results

Measured on fez `d91cbe7`, Chromium through Playwright, cross-origin isolated pages (5 us timer), 5 page loads x 20 samples after 5 warm-ups per case and variant, variants interleaved.
Render CPU per action is the synchronous time of every render the action caused, in ms (median, with the interquartile range for `stock`).
Harness, cases and prototypes are in `./benchmark/` (`build.js`, `run.js`, `report.js`, `mailboss.js`); raw data in `./tmp/part-renderer-*.json`, the full report in `./tmp/part-renderer-report.md`.
The cheap fixes were measured as benchmark-only source transforms; after they shipped, the harness builds only `stock` and `profiled`.
The profiled build's phases add up to its measured render CPU (to within 0.15 ms, 1.5%, on every action), so the split below accounts for the whole render.

### Decision

| criterion | result | met |
|---|---|---|
| prototype at least 2x faster than the best cheap fix on 2 of one-cell, reorder, rows | one-cell 24x; reorder 6.2x to 15.5x; rows 1.8x to 2.0x (estimated) | yes |
| no slower than 1.1x on `bench-small` and `bench-skip` | 0.2x to 0.6x of the best cheap fix | yes |
| mail-boss: removable work at least half of render CPU | 40% | no |

**Stop.** The part model wins by an order of magnitude on synthetic lists, but on mail-boss's real templates the work it removes is 40% of render CPU, so a perfect part renderer would make mail-boss renders at most about 1.7x faster.
The rest is component mounting (20%), `beforeRender` code in the components (20%) and template evaluation (7%), which a part renderer does not touch.
Eligibility points the same way: 81% of mail-boss render CPU is in templates that need the last phase (child components, form controls or slots), and 14% in templates with `{@html}` (`ui-icon` alone renders 577 times), which no phase covers.

Next, instead of the part renderer:

* Shipped: the cheap fixes that paid, a1 (the plugin emits the directives a template can produce, `FEZ_TEMPLATE.directives`, and the runtime skips the other post-render scans, 1.1x), a5 (the differ pairs keyed siblings that kept their order without its key maps, 1.0x to 1.2x) and a3 (hash-skip compares the previous HTML string, up to 1.3x when many children re-render); together 1.1x to 1.5x.
  a2 (skip the handler regex) gained nothing measurable and is dropped.
* Measure the two biggest real costs next: component mount (20% of mail-boss render CPU, for example `fezRegisterBindMethods` walks the prototype chain and binds every method on every mount) and the per-render `beforeRender` derivations of the hottest components.

### Render CPU per action

| case | action | stock | best 0a | a1235 | proto | vanilla | proto vs best 0a |
|---|---|---|---|---|---|---|---|
| bench-one-cell | cell | 22.2 (21.2-23.2) | 16.0 a1235 | 16.0 | 0.665 | 0.025 | 24.0x |
| bench-reorder | swap | 14.1 (13.5-14.8) | 10.9 a1235 | 10.9 | 0.705 | 0.035 | 15.5x |
| bench-reorder | reverse | 14.9 (14.5-15.5) | 13.1 a1235 | 13.1 | 2.12 | 1.51 | 6.2x |
| bench-reorder | remove | 11.9 (11.6-12.4) | 9.59 a1235 | 9.59 | 0.650 | 0.030 | 14.8x |
| bench-reorder-flip | swap | 22.9 (22.3-23.9) | 20.3 a1235 | 20.3 | - | - | - |
| bench-reorder-flip | reverse | 34.4 (33.3-36.1) | 31.8 a1235 | 31.8 | - | - | - |
| bench-reorder-flip | interrupt | 65.5 (63.5-71.5) | 60.3 a1235 | 60.3 | - | - | - |
| bench-form | input | 2.67 (2.59-2.82) | 2.33 a1235 | 2.33 | - | - | - |
| bench-form | bound | 2.61 (2.49-2.72) | 2.26 a1235 | 2.26 | - | - | - |
| bench-form | unrelated | 2.56 (2.52-2.63) | 2.25 a1235 | 2.25 | - | - | - |
| bench-form | reset | 2.70 (2.62-2.78) | 2.42 a1235 | 2.42 | - | - | - |
| bench-rows | primitive | 9.60 (9.34-10.1) | 8.06 a1235 | 8.06 | - | - | - |
| bench-rows | replace | 9.31 (8.91-9.69) | 7.66 a1235 | 7.66 | - | - | - |
| bench-rows | inplace | 9.27 (8.94-9.69) | 7.58 a1235 | 7.58 | - | - | - |
| bench-rows | unrelated | 9.20 (8.89-9.60) | 7.41 a1235 | 7.41 | - | - | - |
| bench-rows | slot | 9.34 (8.92-9.84) | 7.63 a1235 | 7.63 | - | - | - |
| bench-rows | append | 12.3 (11.8-12.8) | 10.3 a1235 | 10.3 | - | - | - |
| bench-rows-cb | unrelated | 9.31 (9.02-9.72) | 6.25 a1235 | 6.25 | - | - | - |
| bench-toggles | open | 0.928 (0.895-0.975) | 0.775 a1235 | 0.775 | - | - | - |
| bench-toggles | close | 0.837 (0.785-0.895) | 0.680 a1235 | 0.680 | - | - | - |
| bench-skip | unread | 0 (no render) | 0 | 0 | 0 | - | - |
| bench-skip | refresh | 0.106 (0.104-0.112) | 0.096 a1235 | 0.096 | 0.056 | - | 1.7x |
| bench-skip | back | 0.108 (0.103-0.113) | 0.097 a3 | 0.098 | 0.050 | - | 1.9x |
| bench-skip | handlers | 0.125 (0.119-0.133) | 0.113 a1235 | 0.113 | 0.067 | - | 1.7x |
| bench-skip | prop | 1.39 (1.36-1.41) | 1.10 a1235 | 1.10 | 0.052 | - | (no child in proto) |
| bench-small | inc | 0.084 (0.075-0.091) | 0.066 a1235 | 0.066 | 0.013 | 0.011 | 4.9x |

* At 4x CPU throttling the ratios hold (one-cell: stock 94 ms, a1235 67 ms, prototype 2.5 ms).
* `bench-rows-cb`: a fresh callback prop re-renders all 500 rows on every parent render (501 renders per action); they hash-skip, so it costs about the same as `bench-rows` without callbacks.
* Mount: the prototype mounts 2x to 4x faster than stock (one-cell cold mount 10.7 ms stock, 7.9 ms a1235, 4.5 ms prototype); teardown is equal; memory retained after 10 mount cycles is within 2% between stock and a1235.

### Where a stock render spends its time

Removable = parse, morph, post-process, key promotion, hash, handler rewrite, input save / restore, keep (exclusive times; child renders, mounts and prop refreshes are their own phases).

| case | action | render | removable | top phases |
|---|---|---|---|---|
| bench-one-cell | cell | 23.0 | 92% | morph 15.0, parse 2.54, template 1.46, inputs 1.23, keys 1.14 |
| bench-reorder | swap | 14.5 | 92% | morph 10.2, parse 1.34, template 0.905, inputs 0.730, post 0.525 |
| bench-reorder-flip | reverse | 35.5 | 51% | flip 16.6, morph 13.7, parse 1.54, post 1.37, template 0.930 |
| bench-form | input | 2.82 | 87% | morph 1.44, parse 0.385, template 0.305, inputs 0.230, post 0.212 |
| bench-rows | unrelated | 9.98 | 57% | morph 4.03, child-props 1.35, child-refresh 0.945, post 0.750, preserve-check 0.717 |
| bench-rows-cb | unrelated | 11.4 | 53% | hash 2.44, morph 1.84, child-props 1.47, template 1.38, child-refresh 1.26 |
| bench-toggles | open | 0.962 | 87% | morph 0.500, parse 0.150, template 0.080, post 0.065, keys 0.055 |
| bench-skip | refresh | 0.131 | 15% | template 0.091, render 0.015, hash 0.011, handlers 0.009 |
| bench-small | inc | 0.124 | 76% | morph 0.041, render 0.017, parse 0.016, post 0.013, keys 0.010 |

### Mail-boss sample

A scripted session in the running app (28 steps: inbox and every mailbox, a message, compose with typing, every chat container, six calendar views, admin org and container panes): 1422 renders, 340 ms render CPU, no page errors.

| phase | ms | share |
|---|---|---|
| mount (child construction, init, onMount, props) | 70.5 | 20% |
| before (`beforeRender` code) | 69.8 | 20% |
| morph (removable) | 53.1 | 15% |
| parse (removable) | 34.7 | 10% |
| post-process (removable) | 24.4 | 7% |
| template | 23.6 | 7% |
| other removable (keys, inputs, hash, handlers, keep) | 26.1 | 8% |
| everything else | 45.0 | 13% |

| first phase that could render the template | components | share of render CPU |
|---|---|---|
| phase 4 (components, controls, slots) | 56 | 81% |
| never (`{@html}`) | 4 | 14% |
| unknown (not in the sources) | 2 | 2% |
| phase 3 (blocks) | 1 | 2% |
| phase 2 (static) | 5 | 1% |

## Technical design (Phase 1 onward, if Phase 0 says go)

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
    // evaluated in the render pass, returns the values array (nested arrays for blocks)
    values: function () { const fez = this; return [fez.state.items.map(...), [fez.state.mode], fez.state.count] },
  },
}
```

* `html` is parsed once per component class into a `<template>`, in the context the class root needs (table rows, SVG, `textarea` / `title` content), since `createRootNode` can pick the root element per node.
* Markers: element holes get a `fez-p` attribute (removed after the first walk), text and block holes are comment markers.
  Markers stay in `childNodes` after mount; their effect on code that walks children, on serialized HTML and on adjacent text nodes is specified and tested.
* `values()` replaces the template literal: same expressions, same free-name rewriting (`rewriteFreeNames`), same lexical scope for module names, but raw values instead of escaped strings.
  Values are normalized before comparison the way the string path renders them (nullish text is empty, quoted and unquoted boolean attributes as `Fez.util.htmlAttr` and the post-render cleanup treat them).
* A template is eligible only if every construct maps to a supported hole kind; anything else keeps today's literal path, decided per component at build time, and the plugin can report why.

### Hole kinds

| Template construct | Hole | Commit on change |
|---|---|---|
| `{expr}`, `{@json}` | `text` | one text node's `data` |
| `attr={expr}`, `"a {b} c"`, `class:x`, `style:x` | `attr` | `Fez.util.htmlAttr` rules, `class:` / `style:` merged as today |
| `value`, `checked`, `selected`, `textarea` body, `select` options | `control` | a policy matching the differ: no write to a focused control, file inputs untouched, defaults compared, `select` options reconciled together, bound and ref'd controls keep typed values. Until it exists, templates with controls stay on the literal path. |
| child component tag | `component` | one commit per component per render: all attributes and raw props assembled, the `PROPS` schema applied once, removed keys and defaults handled, then `fezApplyProps` with the complete props object, so `onRefresh` fires once, with an empty `changed` on passes that reach it today. Holds the mounted wrapper or instance, never the original tag, which mounting replaces. Supports `node.props` before connection. |
| `on<event>`, braced `fez:use` | `handler` | handlers and actions stay in `RenderSlots`: captured values and loop indices are refreshed on every render even when nothing visible changed, dispatch resolves the current slot, `this` and cancellation behave as today, and slots publish only when the render succeeds |
| `:prop` on a plain element | none | not processed by `fezRenderPostProcess` today; compatibility defined separately before it is eligible |
| `fez:this`, `fez:bind`, `fez:class`, `fez:use` | `element` | the post-process step for that node only; `fez:bind` re-reads its state path and updates its destination after a reorder |
| `fez:keep` | `keep` | a boundary: the mounted subtree is preserved while the keep value is unchanged and replaced when it changes; holes inside are not committed while it is kept (the todo demo keeps `Math.random()` in a kept subtree on purpose) |
| `{#if}` / `{:else if}` / `{:else}` / `{#unless}` | `branch` | keep the instance of the active branch, swap on branch change |
| `{#each}` / `{#for}` | `each` | unkeyed: by index; keyed: reorder by key for single-root rows only at first. Identity rules match the compiler's today: `key=` on the first element, explicit `key` wins, positional internal keys inside rows, `fez-key` / `_fezKey`, nested loops, duplicate keys, generated `fez:this` ids |
| `{#key expr}` | `branch` | new instance when `String(expr)` changes, with the same visible key the compiler emits now |
| `{#await}` | `branch` | driven by `Fez._.fezAwait`, with await ids that include the enclosing loop indices |
| `{@html}` | not eligible | needs a range-aware differ (the current one diffs all children of an element target); templates with it stay on the literal path |
| `{@const}`, `{@block}` | none | compile time, with `{@const}`'s branch-local scope kept |
| `<slot />` | `slot` | the existing protocol, extracted and shared: mount-time placement of the moved children, the live-slot preservation check, parent-owned directives and CSS ownership (`fez-slot`); rebuild and unwrap unchanged |

### Runtime

* New module `./src/fez/lib/part-renderer.js` in the core: `createInstance(template)` clones and walks the template once; `commit(instance, values)` compares and commits.
* Comparison: `Object.is`, plus the store version for objects read from the store (`storeVersion`), the rule `RenderSlots.valuesChanged` uses today.
* Transaction: every expression that can throw (values, keys, attribute normalization, prop assembly) is evaluated before the first DOM write; cached values, versions and handler tables are published only after the commit succeeded.
  A template error keeps the last DOM and goes to the `onError` boundary as today; recovery from a failure inside the commit is specified and tested separately.
* Scope: `fezRenderPass` keeps its boundaries. Values are evaluated inside the render scope (read tracking, `beforeRender`, tasks); child mounts, prop commits and post-process run with the silent scope and read tracking suspended exactly where the morph suspends them today, so a child callback, publish or error boundary can still schedule a parent render.
* Removal: holes that remove nodes call the differ's removal hooks (`beforeRemove` on the node and descendant components before detachment or outro), keep `_fezLeaving` and pointer-event suppression during an outro, and detach for sure afterwards; the MutationObserver stays the safety net, not the mechanism.
* Directives per affected node: `fez:in` when a branch or row instance is inserted, `fez:out` before removal, `fez:animate="flip"` measured around an `each` reorder, `fez:animate="height"` unchanged.
* External DOM: a parent never morphs into a part-rendered child (preserved children refresh through props); pjax and `Fez.nodeMorph` preserve or rebuild components by today's rules.

## Phases

0. Measure (above): harness, 0a, 0b, decision. Stop or go.
1. Compiler feasibility.
   * Build the IR before the destructive rewrites in `compileTemplateLiteral` (handlers, colon props, keys), keeping lexical scope, TypeScript import retention, module-name diagnostics, truthiness helpers and await ids.
   * Eligibility report over `./pages_src/root/fez/` and mail-boss: templates eligible, fallback reasons, and their share of render CPU from the Phase 0 sample. The review's in-memory compile of the 58 demo files counted 60 templates, 40 with handlers or actions and 42 with blocks, so early eligibility is narrow.
2. Static structure: `text`, `attr`, `handler`, `element` holes; templates without blocks, controls, components or slots.
3. Blocks: `branch` and `each` (keyed single-root rows first), `keep`.
4. Components and slots: `component` hole with the one-commit protocol, `slot`, transitions, `control`.
5. Parity.
   * Fixtures compiled with `compileFileToModule` in both modes; every test asserts which renderer actually ran (many existing browser fixtures use runtime `HTML` or `Fez.compile`, which stay on the literal path).
   * Behavioral assertions beyond `innerHTML`: node and component identity, focus and selection, live form properties, handler closures and indices, lifecycle counts, animation behavior.
   * Mixed trees: literal parents with part children and the reverse, nested slots, rebuild and unwrap.
6. Default on: the plugin emits parts for every eligible template, the `parts` option is removed, and the docs (`./AGENTS.md`, `./README.md`, changelog) describe the external-DOM-edit difference.

## Affected files

* `./src/fez/lib/template-compiler.js`: the IR alongside the literal output.
* `./src/fez/lib/template-precompile.js`, `./src/fez/compile-module.js`, `./src/fez/plugin.js` (today it forwards only `minify`): emit `FEZ_TEMPLATE.parts`, the `parts` option, eligibility reasons.
* `./src/fez/lib/part-renderer.js` (new), `./src/fez/instance.js` (`fezRenderPass` branch), `./src/fez/connect.js` (class setup).
* `./src/fez/lib/morph.js`, `./src/fez/lib/fez-morph.js`: removal hooks, slot placement and live-slot refresh extracted for sharing.
* `./src/fez/lib/render-slots.js`: kept for handlers and actions.
* `./src/fez/lib/transitions.js`: in / out / flip hooks callable per part instance.
* `./benchmark/` (Phase 0), `./test/part-renderer.test.js`, browser parity runs.

## Validation and acceptance criteria

* Phase 0: the decision above, recorded with its tables.
* Production: on the Phase 0 cases, the real renderer (not the prototype) is at least 2x faster in synchronous renderer CPU than the shipped renderer with the 0a fixes on the target cases, and no slower than 1.1x on `bench-small` and `bench-skip`; the mail-boss sample confirms the gain on real templates.
* All unit and browser tests pass, with the parity tests asserting the parts renderer ran.
* Core build growth at most 8 KB minified across its chunks; emitted module size per component reported for mail-boss.

## Open questions

* Opt-in shape during rollout: a plugin option for the whole app (proposed) or per component (`META = { parts: true }`), which helps bisect a parity bug in a large app.
* Whether to keep the morph as a debug fallback after the default switch (a `Fez.parts = false` switch) or delete the literal path for precompiled templates.
* `{@html}`: a range-aware differ (keeps focus and child components inside) or a plain replace (simpler, like Lit's `unsafeHTML`).

## Deferred questions

* Dirty tracking below the top-level state key, so unchanged rows skip evaluation too: the only route to render cost proportional to what changed.
* Parts for runtime-compiled templates: possible (the compiler could build the IR in the browser), but it only pays off for apps that do not use the plugin.

## Answered decisions

* Precompiled templates only: the plugin sees the whole template, and the runtime compiler stays as it is.
* The morph remains the mechanism for HTML that comes from outside a template.
* Phase 0 is a hard gate, and the bar is the best cheap fix to the current renderer, not the current renderer.
* Instrumentation is a benchmark-only source transform, because outside wrappers miss per-instance bound methods and internal calls.
* Phase 0 stopped the part renderer: on mail-boss the work it removes is 40% of render CPU (bar: 50%), and 95% of that render CPU sits in templates only the last phase or no phase covers.

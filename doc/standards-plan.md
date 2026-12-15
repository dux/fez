# Make Fez closer to web standards and Lit ergonomics

## Context

Mail boss (`~/dev/rust/mail-boss`, 184 components, about 52k lines of `.fez`) asked whether Lit would be a better UI choice than Fez.
The answer was no for an existing app: a rewrite costs months and ends with the same product.
Instead, Fez fixes the gaps that make it feel non-standard.
The plan was reviewed by gpt-6.3-astra against this repo and mail-boss; its corrections are folded in.

## Findings

| Mail boss gotcha | Status | Evidence |
|---|---|---|
| No `<` / `>` in attribute expressions | Stale for the plugin, runtime strings and `<xmp fez>` | Rendered correctly in all three; `<template fez>` / `<fez-inline>` read back from the DOM did not decode quoted `:prop="a > b"` and `class:x="a > b"` |
| `disabled=""` counts as true | Deliberate | `FezBase.toBoolean` in `./src/fez/instance.js`; unlike native HTML, `"false"`, `"0"`, `"off"` are false |
| A prop the template does not read skips the re-render | Wrong as stated | `fezApplyProps` schedules a render for every changed prop; the hash-skip only skips the morph when the output is identical |
| No `import.meta`, nothing after `class {}` | Real (plugin) | `addField` in `./src/fez/lib/class-source.js` injects fields before the last `}`; `assertScriptSyntax` in `./src/fez/compile-module.js` checks with `new Function` |
| Templates cannot see module-level names | Partly | Imports are hoisted and reachable through the global fallback; local `const` and functions are not in the render function's scope |
| Scoped CSS reaches into child components | Real | `:fez` becomes the descendant selector `.fez.<name>-fez` (`./src/fez/root.js`) |
| The tag is replaced by `<div class="fez x-fez">` | Default | `connectNode` in `./src/fez/connect.js`; `NAME` picks another element |

Correctness bugs found on the way:

* `fezApplyProps` called the public, overridable `refresh()`, so a component with its own `refresh()` (mail boss has four) ran that instead of re-rendering on a prop change.
* `fez-bind` called the public `val()`, with the same collision risk.
* `RenderSlots.beginRender` replaced the previous render's slots before the render committed.
  A render that threw left its partial values and loop handlers in place: the DOM kept old keys that now resolved to the failed render's values, and the next render compared against values that never reached the DOM.

## Plan

Each step lands with tests, demo and `<info>` text where it adds a feature, and is checked against mail boss before release.

1. Comparisons and docs (done).
   * Browser regression test that renders comparisons in attributes, boolean attributes, `class:`, `:prop` and text through the plugin, a runtime `HTML` string, `<xmp fez>` and `<template fez>`.
   * DOM read-back decodes `&lt;` / `&gt;` / `&amp;` in quoted `:prop`, `class:` and `style:` values too.
   * Mail boss: correct the gotchas in `./AGENTS.md` and `./doc/frontend.md`.
2. Render correctness (done).
   * Internal code schedules renders through `fezScheduleRender()`, never the overridable `refresh()`; `fez-bind` sets values without the public `val()`.
   * `RenderSlots` is transactional: a render writes to pending slots, `commitRender` swaps them in, and a render that does not commit drops them, so the DOM keeps resolving the values it was rendered with.
3. One shared acorn parser for the plugin and `fez compile` (done).
   * `./src/fez/lib/script-module.js` parses the script as `export default class {` (a bare body is wrapped), keeping script line and column in errors.
   * Code after the class and `import.meta` work; `CSS` / `CSS_GLOBAL` are static assignments in the module, which `connect.js` reads from the class.
   * Imports are emitted one statement per binding; two `<xmp fez>` definitions binding one name to different imports is a build error, and an `export` in a script is one too.
   * `fez compile` validates with the same parser and `-o` prints the module the plugin emits.
   * The runtime compiler splits at the class's closing brace, so code after the class works there too.
4. Templates see module scope (done, bundler plugin).
   * The render function sits inside its component's block, so imports, top-level `const` and functions resolve lexically.
   * Precedence: template locals, reserved Fez names, module bindings, component members, globals.
   * A name the template reads that is both a module binding and a class member is a build error (not a warning: the precedence would change what it reads silently); `fez.name` picks the member.
   * TypeScript stripping keeps imports only the template reads.
   * Runtime-compiled templates follow in step 6.
5. CSS isolation (done): `@scope`, with today's descendant CSS as the fallback where the browser has no usable `@scope` (`Fez.css.scoped`).
   * Compared compiler-generated ownership markers (Svelte style) with `@scope`, on the DOM fez renders for a parent with a live-slot child holding a grandchild, an unwrap-slot child (`ui-card`) and `{@html}` content, in Chromium (Playwright), Safari 26.6 and Firefox 160 (see "CSS isolation prototype" below).
   * Implemented as: selectors and specificity unchanged, the subject gets a weightless `:where(:scope, :scope *)`; slot content carries `fez-slot="<owner>"` (`./src/fez/lib/slot-owner.js`).
   * Mail boss audit (Chromium, 15 pages of the three apps): no computed style differs between `@scope` and the fallback; the one cross-component match (`tpl-settings` rules on `key-card` internals) repeats styles `key-card` sets itself.
6. Runtime module loading (done): not Blob `import()`, which would make every runtime compile asynchronous and break relative imports.
   * A runtime-compiled script runs as classic code, as before; `./src/fez/lib/runtime-module.js` lowers its static imports to `await import()` (only then is registration asynchronous) and `import.meta` to `{ url }` of the `.fez` file; relative specifiers resolve against the file, bare ones through `Fez.head({ importmap })`, then the page importmap.
   * The template is compiled in the script's scope (`FEZ_SCOPE`, a direct eval in the generated code), so it reads module-level names like the plugin's; `with (this)` keeps member-before-module order there, and the plugin's ambiguity error makes the two agree on every script it accepts.
   * The previous path ran scripts with imports as an inline `<script type="module">`, so their relative imports resolved against the page.
7. Native custom-element hosts: not doing.
   Mail boss `ui-button`, `ui-form` and `ui-card` render as real `button` / `form` / `a` elements, so this touches accessibility and form submission, not only `display`, and no user would see a difference.
   Revisit only if fez components must live inside non-fez apps that expect real custom elements.

Release notes:

* Browser tests read `./dist`: build before testing.
* Do not publish intermediate breaking steps without a mail boss check.

## Rollout

1. Implement every step in this repo.
2. Vendor the result into mail boss (`./doc/architecture.md` vendoring steps, including `bun install`) and run its checks: `cd web && bun run lint && bun run fez`, the build, and a browser pass over Mail, Org Admin and Server Admin.
3. When everything passes there, upgrade every other Fez app (projects tagged `fez` in `~/dev/app-index.md`): bump Fez, run `fez refactor` and `fez compile` on its components, fix what they report, and check each app in a browser.

## CSS isolation prototype

Goal: a component's scoped rules reach its own markup (slot content included, wherever a child puts it) and the root of a child it renders, never a child's own markup.
Today they reach every descendant.

The forms compared, for a parent `p` with the rule `.title { color: red }`:

* Today: `.fez.p-fez .title`.
* Markers: every element a template renders carries `fez-o="<component>"`, the wrapper keeps the attribute of the template that rendered its tag, and each rule requires it on its subject: `.fez.p-fez .title:where([fez-o="p"])`.
* `@scope`: a component's top-level slot nodes carry `fez-slot="<component>"`, and its CSS is one block whose roots are its wrapper and those slot nodes, and whose limits are the inside of every other component and other components' slot nodes:
  `@scope (.fez.p-fez, [fez-slot="p"]) to (:scope .fez > *, :scope[fez-slot="p"]:not(.p-fez).fez > *, :scope [fez-slot]:not([fez-slot="p"])) { .fez.p-fez .title:where(:scope, :scope *) { ... } }`.
  A rule inside `@scope` without `:scope` gets `:where(:scope) ` prepended, which would put the root out of reach, and `&` weighs nothing; so the selector stays as today and its subject gets `:where(:scope, :scope *)`, which matches everything in scope, weighs nothing and names `:scope`.

Results (the same in all three engines):

| Case | Today | Markers | `@scope` |
|---|---|---|---|
| Parent's own markup and inputs | styled | styled | styled |
| Root of a child (`.c-fez`) | styled | styled | styled |
| Child's own markup | leaks | isolated | isolated |
| Grandchild inside slot content | leaks | isolated | isolated |
| Child's rules on the parent's slot content | leak | isolated | isolated |
| Slot content in a live slot (`ui-form`) | styled | styled | styled |
| Slot content in an unwrap slot (`ui-card`) | styled | styled | styled |
| `{@html}` and third-party DOM (Tiptap) | styled | **not styled** | styled |
| Specificity | `.fez.p-fez` | same | same |
| Insert + style + layout, 3000 rows, Chromium | 27 ms | 27 ms | 30 ms |

Why `@scope`:

* Markers cannot reach markup the template did not render: mail boss has 16 `{@html}` in 12 components, `ui-icon` renders its SVG that way (`.glyph svg` would stop applying to every icon), and `ui-md-editor` styles Tiptap's DOM.
  Every such rule would need `:global()`.
* Markers add an attribute to every rendered element (HTML size, morph work); `@scope` marks only the top-level nodes of slot content.

Costs and risks of `@scope`:

* Support: Chrome 118, Firefox 146, Safari 26.4 (Safari 17.4-26.3 has it, but 26.0-26.3 does not apply it to `<input>` and `<textarea>`; per MDN browser-compat-data).
  Fez flattens CSS at runtime (`Fez.css.global`), so it can pick the form per browser: `@scope` where `CSSScopeRule` exists and the engine is not Safari 26.0-26.3, today's descendant CSS elsewhere.
  Those browsers keep today's leaks, nothing more.
* About 12% more style time on a 3000-row page.
* Scope proximity becomes a cascade step after specificity: at equal specificity a scoped rule beats an unscoped one regardless of order.
* Breaking for apps: rules that style another component's markup stop applying (intended); each app needs a browser pass.

Implementation outline:

* Runtime: when slot content moves into a child (`fezSlot`, live slot morphs, unwrap), its top-level elements get `fez-slot="<owner>"`; the owner is the nearest `[fez-slot]` or `.fez` ancestor of the custom tag.
* CSS: `flatten_css` puts each selector that names the component root into the component's `@scope` block with the subject marker; `:global()` rules and hoisted at-rules stay outside the block.
* Tests: the prototype cases as browser tests, plus a mail boss audit for rules that relied on reaching into other components.

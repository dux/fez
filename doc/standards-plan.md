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
   * Runtime-compiled templates still run as `with (this)`; they follow with step 6.
5. CSS isolation, prototype only.
   * Compare compiler-generated ownership markers (Svelte style, parent ownership kept through slots) with `@scope`.
   * `@scope` cannot recover parent-owned slot content inside a child, changes specificity, and Safari 26.0-26.3 does not apply scoped rules to inputs and textareas.
   * Test both against real mail boss forms (`ui-form` live slots, `ui-card` unwrap) before choosing.
6. Runtime module loading (`<script fez>` through Blob `import()`) is its own decision: `Fez.compile` is synchronous today.
7. Native custom-element hosts stay deferred.
   Mail boss `ui-button`, `ui-form` and `ui-card` render as real `button` / `form` / `a` elements, so this touches accessibility and form submission, not only `display`.

Release notes:

* Browser tests read `./dist`: build before testing.
* Do not publish intermediate breaking steps without a mail boss check.

## Rollout

1. Implement every step in this repo.
2. Vendor the result into mail boss (`./doc/architecture.md` vendoring steps, including `bun install`) and run its checks: `cd web && bun run lint && bun run fez`, the build, and a browser pass over Mail, Org Admin and Server Admin.
3. When everything passes there, upgrade every other Fez app (projects tagged `fez` in `~/dev/app-index.md`): bump Fez, run `fez refactor` and `fez compile` on its components, fix what they report, and check each app in a browser.

# Mount cost

## Summary

Phase 0 of `./doc/feature/part-renderer.md` found component mounting to be one of the largest costs in mail-boss's render CPU.
This note splits that cost into the steps of `connectNode` (`./src/fez/connect.js`), measured with the benchmark harness (`./benchmark/`, the `mount` transform in `./benchmark/instrument.js`), and lists what to fix, cheapest first.
It measures the runtime after the Phase 0 fixes (`30b5c81`).

## Method

* Synthetic: `bench-mount` mounts 500 small child components (one string and one Number prop, one text node, a `style:` directive), the shape of `ui-icon` and `ui-avatar`; `bench-rows` cold-mounts 500 message rows.
  `bun benchmark/run.js --profiled --loads 3`, Chromium, exclusive phase times, medians.
* Real app: `bun benchmark/mailboss.js` with the same profiled core, the 28-step mail-boss session of Phase 0 (1422 renders; `ui-icon` alone renders 577 times, `ui-button` 157, `ui-avatar` 83).
* Each `mount:*` phase wraps one statement of `connectNode`; `mount` alone is what is left of `connectNode` outside them (DOM replace, class names, identity attributes, instance registry, slot ownership).
  A child's own first render is not part of its mount: it is its own render (template, parse, morph, post-process).

## Results

| step | what it is | 500 icons (ms) | mail-boss session (ms) |
|---|---|---|---|
| `mount:bind-methods` | `fezRegisterBindMethods`: walk the prototype chain, bind every method (59 on FezBase plus the component's) onto the instance | 4.78 | 17.6 |
| `mount` (rest of `connectNode`) | replace the tag, classes, identity attributes, registry, slot owner | 2.62 | 15.6 |
| `mount:props` | `getProps`: read attributes, `:prop` slots, `data-props`, cast through `PROPS` | 2.12 | 13.8 |
| `mount:construct` + `mount:user-class` | `new klass()`: the user class's field initializers, copying FezBase's fields | 1.19 | 7.1 |
| `mount:state`, `mount:global-state`, `mount:register` | the reactive store, the globalState proxy, the rest of `fezRegister` | 1.35 | 4.2 |
| `mount:signature`, `mount:root`, `mount:slot` | `outerHTML` snapshot, wrapper element, moving the children | 0.52 | 2.1 |
| framework total | | 12.6 | 60.4 |
| `mount:init`, `mount:onMount`, `mount:onRefresh` | the component's own code | 0.34 | 18.9 |

* 500 icons: mounting is 12.9 ms of the action's 18.6 ms render CPU (69%); the 500 first renders are the remaining 5.7 ms.
  Per component: about 25 us of framework work, of which 9.6 us is binding methods.
* Mail-boss: the framework's part of mounting is 60 ms of 334 ms render CPU (18%); binding methods alone is 5%, the same as all post-render processing (21 ms).
* For comparison in the same session: `beforeRender` code in components 71 ms (21%), morph 46 ms, parse 31 ms, template evaluation 26 ms.

## Fixes, cheapest first

1. Bind methods lazily.
   Today every mount creates about 60 bound functions and adds each as an own property of the instance.
   A getter on the class prototype that binds on first access and caches the bound function on the instance keeps the contract (`this.method` passed as a callback keeps `this`) and costs nothing for the methods an instance never hands out.
   The list of method names is computed once per class instead of walking the prototype chain on every mount.
   Expected: most of `mount:bind-methods` (5% of mail-boss render CPU, 26% of the icon mount).
2. Precompute per class what `connectNode` and `getProps` recompute per instance: the `PROPS` casting plan (which attributes to read, their casters and defaults), and the field names `ensureFezBase`'s constructor copies from FezBase.
   Expected: part of `mount:props` and `mount:construct` (about 6% of mail-boss render CPU together).
3. Split the `mount` remainder (15.6 ms in mail-boss) with finer anchors before changing it: the `outerHTML` signature (`mount:signature`) is already small, so the candidates are the identity-attribute loop, `slotOwner` / `markSlotContent` and the tag replacement.
4. Not the framework's: 19 ms of component `init` / `onMount` / `onRefresh` and 71 ms of `beforeRender` code in mail-boss belong to the app; the per-component numbers in the sample (`benchmark/mailboss.js` output) point at the components to look at.

Fix 1 and 2 each need the whole test suite and a before/after run of `bench-mount` and the mail-boss sample.

## Fixes applied

* Fix 1, as measured: lazy binding (an accessor per method that binds on first access) made the icon mount slower, 18.6 ms to 22.0 ms: the first access of each method an instance calls during its mount and first render (`init`, `beforeRender`, the render steps) paid for an accessor call and a `defineProperty`, which costs more than binding them all up front.
  What shipped instead: the method list is collected once per class (no prototype walk per mount), and FezBase's internal `fez*` methods (27 of 59) are no longer bound, since Fez only calls them as methods; every public and component method is still bound at mount.
* Fix 2: `getProps` reads attributes with `getAttributeNames` / `getAttribute` (iterating `node.attributes` builds an `Attr` object each) in one pass, and `castProps` walks a memoized list of the `PROPS` names.
  The constructor's field copy was left as it is: it is a few FezBase fields, about 2 us per mount together with the user class's initializers.

| step | 500 icons before | after | mail-boss before | after |
|---|---|---|---|---|
| `mount:bind-methods` | 4.78 | 2.69 | 17.6 | 10.2 |
| `mount:props` | 2.12 | 1.67 | 13.8 | 13.2 |
| icon mount action, total render CPU | 18.6 | 15.7 | - | - |

The mail-boss session totals vary by more than these steps between runs (live data, 334 ms and 361 ms render CPU), so only the per-step numbers compare.
In mail-boss, `getProps` time is dominated by what the props carry (`:prop` render slots, casting), not by reading attributes, which is why it barely moved there.

---
title: "A lean core runtime and this.task()"
description: "Bundled apps can load the core runtime and only the addons they use, and components get async tasks that abort when their dependencies change."
date: "2026-12-17"
slug: "lean-core-and-tasks"
author: "Dino Reic"
authors:
  - name: "Dino Reic"
    url: "https://github.com/dux"
tags:
  - "bundler"
  - "async"
  - "api"
---

```js
import '@dinoreic/fez/core' // about 25 KB gzipped, the full build is about 57 KB
import '@dinoreic/fez/pjax' // only if the app uses it
import './components/user-card.fez'
```

When every component is precompiled by the bundler plugin, the runtime template compiler is dead weight.
`@dinoreic/fez/core` is the runtime without it.
The compiler, pjax with `Fez.url`, `Fez.$` and the dev tools are addons: `@dinoreic/fez/compiler`, `@dinoreic/fez/pjax`, `@dinoreic/fez/dollar` and `@dinoreic/fez/dev`.
`@dinoreic/fez` is still the core with every addon, so nothing changes for apps that use it.
The CSP build (`@dinoreic/fez/csp`) drops the compiler too, since it could never run there: about 99 KB minified instead of 163 KB.

```js
init() {
  this.task('user', ([id], { signal }) => fetch(`/api/users/${id}`, { signal }).then(r => r.json()), () => [this.props.id])
}
// {#await state.user}<p>Loading</p>{:then user}<b>{user.name}</b>{/await}
```

`this.task(key, fn, deps)` puts the promise in `this.state[key]` for `{#await}`.
It runs again when `deps()` changes, and its reads are tracked like template reads.
A rerun aborts the previous request through its `AbortSignal`, destroy aborts the current one, and a superseded result never lands.
Without a key, `this.task(fn, deps)` leaves state to `fn`, which checks `signal.aborted` after each `await`: the latest run wins and a reload keeps the current DOM, the shape for data a component edits after loading.

Breaking changes:

* In the CSP build, runtime compiling reports `needs the runtime compiler` instead of the CSP error, and `<fez-inline>` is not registered.
* `this.$root` is a getter added by the dollar addon; assigning it throws.

// Phase 0 benchmark collector (doc/feature/part-renderer.md), loaded before fez.
// Every benchmark build reports fezRender through begin/end: render CPU per
// action is the time of top-level renders (a child render inside the parent's
// morph is part of it, a child render in a later frame is a top-level render of
// its own). The profiled build adds enter/leave around each step, kept on one
// stack, so every phase gets its exclusive time.
(() => {
  const now = () => performance.now();
  const stack = []; // open phases: { phase, since }
  const renders = []; // open renders: { name, t, child }
  let counters;

  const reset = () => {
    counters = { cpu: 0, renders: 0, teardown: 0, phases: {}, byName: {} };
  };
  reset();

  const add = (obj, key, value) => {
    obj[key] = (obj[key] || 0) + value;
  };
  const owner = () => renders.at(-1)?.name || '(none)';

  const bench = {
    reset,
    get counters() {
      return counters;
    },

    begin(fez) {
      const t = now();
      renders.push({ name: fez?.fezName || '?', t, child: 0 });
      bench.enter('render');
      return t;
    },

    end() {
      bench.leave();
      const t = now();
      const r = renders.pop();
      const inclusive = t - r.t;
      const parent = renders.at(-1);
      if (parent) {
        parent.child += inclusive;
      } else {
        counters.cpu += inclusive;
      }
      counters.renders++;
      const byName = (counters.byName[r.name] ||= { renders: 0, cpu: 0, phases: {} });
      byName.renders++;
      byName.cpu += inclusive - r.child;
    },

    enter(phase) {
      const t = now();
      const top = stack.at(-1);
      if (top) {
        add(counters.phases, top.phase, t - top.since);
        add((counters.byName[top.owner] ||= { renders: 0, cpu: 0, phases: {} }).phases, top.phase, t - top.since);
      }
      stack.push({ phase, since: t, owner: owner() });
    },

    leave() {
      const t = now();
      const top = stack.pop();
      add(counters.phases, top.phase, t - top.since);
      add((counters.byName[top.owner] ||= { renders: 0, cpu: 0, phases: {} }).phases, top.phase, t - top.since);
      const parent = stack.at(-1);
      if (parent) {
        parent.since = t;
      }
    },

    destroyed(ms) {
      counters.teardown += ms;
    },

    // Work outside fez (prototype, vanilla) reports the same way
    external: { pending: false },

    pending() {
      if (bench.external.pending) {
        return true;
      }
      for (const fez of window.Fez?._.instances?.values() || []) {
        if (fez._nextTicks?.fezRender) {
          return true;
        }
      }
      return false;
    },

    frame() {
      return new Promise((resolve) => requestAnimationFrame(() => resolve()));
    },

    // Wait until no render is scheduled anywhere; returns the frames it took
    async settle(max = 300) {
      let frames = 0;
      do {
        await bench.frame();
        frames++;
      } while (bench.pending() && frames < max);
      return frames;
    },

    // One sample: `repeat` runs of the action, each followed by a settled DOM
    async measure(action, repeat = 1) {
      await bench.settle();
      reset();
      const t0 = now();
      let frames = 0;
      for (let i = 0; i < repeat; i++) {
        await action();
        frames += await bench.settle();
      }
      const wall = now() - t0;
      const result = { cpu: counters.cpu / repeat, renders: counters.renders / repeat, wall: wall / repeat, frames: frames / repeat, phases: {} };
      for (const [phase, ms] of Object.entries(counters.phases)) {
        result.phases[phase] = ms / repeat;
      }
      return result;
    },
  };

  globalThis.__fezBench = bench;
})();

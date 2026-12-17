import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "bun:test";
import { Window } from "happy-dom";
import FezBase from "../src/fez/instance.js";

// this.task(): a component whose render pass is reduced to what task cares
// about (read collection + fezCheckTasks, which fezRenderPass calls right
// after beforeRender). Frames are driven by hand via flush().

let errors, savedOnError, savedDocument, fez;

// the props setter syncs an attribute on a real element
beforeAll(() => {
  savedDocument = global.document;
  global.document = new Window().document;
});

afterAll(() => {
  global.document = savedDocument;
});

const tick = () => new Promise((r) => setTimeout(r, 0));

function make({ props = {}, rendered = ["user"], bind } = {}) {
  const f = new FezBase();
  f.fezName = "x-task";
  f.root = document.createElement("div");
  f.props = props;
  f._stateRaw = {};
  f.state = f.fezReactiveStore(f._stateRaw);
  f.frames = 0;
  f._queued = false;
  f.fezNextTick = (fn) => {
    f._queued = true;
  };
  f.flush = () => {
    if (!f._queued) return false;
    f._queued = false;
    f.frames++;
    f._fezRendered = true;
    f._isRendering = true;
    f._fezReads = new Set();
    f._fezReadsAll = false;
    try {
      f.noChangeStateTrigger(() => {
        f.fezCheckTasks();
        rendered.forEach((k) => f.state[k]);
      });
    } finally {
      f._isRendering = false;
    }
    return true;
  };
  return f;
}

// first render, as the mount does after init()
const mount = (f) => {
  f._queued = true;
  f.flush();
};

// a fake loader that records every call and lets the test settle it
function loader() {
  const calls = [];
  const fn = (args, { signal }) =>
    new Promise((resolve, reject) => {
      calls.push({ args, signal, resolve, reject });
    });
  return { calls, fn };
}

beforeEach(() => {
  errors = [];
  savedOnError = globalThis.Fez.onError;
  globalThis.Fez.onError = (kind, message) => {
    errors.push({ kind, message });
    return message;
  };
});

afterEach(() => {
  globalThis.Fez.onError = savedOnError;
});

describe("this.task()", () => {
  test("first run at creation assigns a pending promise, then the value", async () => {
    fez = make();
    const { calls, fn } = loader();
    fez.props = { id: 1 };
    fez.task("user", fn, () => [fez.props.id]);
    expect(calls.length).toBe(1);
    expect(fez.state.user).toBeInstanceOf(Promise);
    mount(fez);
    expect(calls.length).toBe(1);
    calls[0].resolve({ name: "A" });
    expect(await fez.state.user).toEqual({ name: "A" });
  });

  test("sync return and sync throw become promises", async () => {
    fez = make({ rendered: ["a", "b"] });
    fez.task("a", () => 5);
    fez.task("b", () => {
      throw new Error("boom");
    });
    mount(fez);
    expect(await fez.state.a).toBe(5);
    await expect(fez.state.b).rejects.toThrow("boom");
    expect(errors.length).toBe(0); // rendered keys are {#await}'s to report
  });

  test("a prop change aborts the old signal and the stale result never lands", async () => {
    fez = make();
    const { calls, fn } = loader();
    fez.props = { id: 1 };
    fez.task("user", fn, () => [fez.props.id]);
    mount(fez);
    expect(calls.length).toBe(1);

    fez.props = { id: 2 };
    fez.fezScheduleRender();
    fez.flush();
    expect(calls.length).toBe(2);
    expect(calls[0].signal.aborted).toBe(true);
    expect(calls[1].signal.aborted).toBe(false);
    expect(calls[1].args).toEqual([2]);

    const current = fez.state.user;
    calls[0].resolve("stale");
    calls[1].resolve("fresh");
    expect(await current).toBe("fresh");
  });

  test("unchanged deps do not rerun", () => {
    fez = make();
    const { calls, fn } = loader();
    fez.props = { id: 1, list: [1] };
    fez.task("user", fn, () => [fez.props.id, "x"]);
    mount(fez);
    fez.fezScheduleRender();
    fez.flush();
    expect(calls.length).toBe(1);
  });

  test("a deps length change reruns", () => {
    fez = make();
    const { calls, fn } = loader();
    let deps = [1];
    fez.task("user", fn, () => deps);
    mount(fez);
    deps = [1, 2];
    fez.fezScheduleRender();
    fez.flush();
    expect(calls.length).toBe(2);
  });

  test("deps reads are tracked: a write to a state key used only in deps reruns", () => {
    fez = make();
    const { calls, fn } = loader();
    fez._stateRaw.id = 1;
    fez.task("user", fn, () => [fez.state.id]);
    mount(fez);
    expect(fez._queued).toBe(false);
    fez.state.id = 2; // outside a render: schedules because deps read it
    expect(fez._queued).toBe(true);
    fez.flush();
    expect(calls.length).toBe(2);
    expect(calls[1].args).toEqual([2]);
  });

  test("destroy aborts the current run and tasks never rerun", () => {
    fez = make();
    const { calls, fn } = loader();
    fez.props = { id: 1 };
    fez.task("user", fn, () => [fez.props.id]);
    mount(fez);
    fez.fezOnDestroy();
    expect(calls[0].signal.aborted).toBe(true);
    fez.props = { id: 2 };
    fez.fezCheckTasks();
    expect(calls.length).toBe(1);
  });

  test("a superseded or aborted rejection is silent", async () => {
    fez = make({ rendered: [] });
    const { calls, fn } = loader();
    const ctl = fez.task("user", fn, () => [fez.props.id]);
    ctl.run();
    calls[0].reject(new Error("old"));
    ctl.abort();
    calls[1].reject(new Error("aborted"));
    await tick();
    expect(errors.length).toBe(0);
  });

  test("a rejection of an unrendered key is reported as 'task'", async () => {
    fez = make({ rendered: [] });
    const { calls, fn } = loader();
    fez.task("user", fn);
    mount(fez);
    calls[0].reject(new Error("down"));
    await tick();
    expect(errors.length).toBe(1);
    expect(errors[0].kind).toBe("task");
    expect(errors[0].message).toContain("down");
  });

  test("a rejection of a rendered key is left to {#await}", async () => {
    fez = make({ rendered: ["user"] });
    const { calls, fn } = loader();
    fez.task("user", fn);
    mount(fez);
    calls[0].reject(new Error("down"));
    await tick();
    expect(errors.length).toBe(0);
  });

  test("run() reruns with fresh deps and aborts the previous run", async () => {
    fez = make();
    const { calls, fn } = loader();
    let n = 1;
    const ctl = fez.task("user", fn, () => [n]);
    mount(fez);
    n = 5;
    const p = ctl.run();
    expect(calls.length).toBe(2);
    expect(calls[0].signal.aborted).toBe(true);
    expect(calls[1].args).toEqual([5]);
    expect(fez.state.user).toBe(p);
    // the render sees the same deps: no second rerun
    fez.fezScheduleRender();
    fez.flush();
    expect(calls.length).toBe(2);
    calls[1].resolve("ok");
    expect(await p).toBe("ok");
  });

  test("abort() aborts the current signal", () => {
    fez = make();
    const { calls, fn } = loader();
    const ctl = fez.task("user", fn);
    ctl.abort();
    expect(calls[0].signal.aborted).toBe(true);
  });

  test("creating a task after the first render schedules one render", () => {
    fez = make();
    mount(fez);
    expect(fez._queued).toBe(false);
    fez.task("user", () => 1, () => [fez.props.id]);
    expect(fez._queued).toBe(true);
  });
});

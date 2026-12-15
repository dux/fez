import { describe, test, expect } from "bun:test";
import RenderSlots from "../src/fez/lib/render-slots.js";
import FezBase from "../src/fez/instance.js";

describe("RenderSlots", () => {
  describe("values (:attr props)", () => {
    test("keys are positional and reset every render", () => {
      const slots = new RenderSlots();
      const a = {}, b = {};

      slots.beginRender();
      expect(slots.set(a)).toBe(0);
      expect(slots.set(b)).toBe(1);
      slots.commitRender();

      slots.beginRender();
      expect(slots.set(a)).toBe(0);
      slots.commitRender();
    });

    test("value() reads without consuming, survives until next beginRender", () => {
      const slots = new RenderSlots();
      const obj = { id: 1 };

      slots.beginRender();
      const key = slots.set(obj);
      slots.commitRender();

      // still there after commit: children deferred to rAF at page load read late
      expect(slots.value(key)).toBe(obj);
      expect(slots.value(key)).toBe(obj);

      slots.beginRender();
      expect(slots.value(key)).toBeUndefined();
    });

    test("a render that does not commit leaves the committed slots in place", () => {
      const slots = new RenderSlots();
      const a = { n: 1 }, b = { n: 2 }, f = () => 0;

      slots.beginRender();
      slots.set(a);
      slots.setHandler(f);
      slots.commitRender();

      // the render throws after writing its slots
      slots.beginRender();
      slots.set(b);
      slots.setHandler(() => 1);
      slots.abortRender();

      // the DOM still holds the committed keys
      expect(slots.value(0)).toBe(a);
      expect(slots.handler(0)).toBe(f);

      // the next render compares against what reached the DOM
      slots.beginRender();
      slots.set(b);
      expect(slots.valuesChanged).toBe(true);
    });

    test("valuesChanged compares the render in flight with the committed one", () => {
      const slots = new RenderSlots();
      const a = { n: 1 }, b = { n: 2 };

      slots.beginRender();
      slots.set(a);
      slots.set(b);
      expect(slots.valuesChanged).toBe(true); // first render, nothing committed
      slots.commitRender();
      expect(slots.valuesChanged).toBe(false); // no render in flight

      slots.beginRender();
      slots.set(a);
      slots.set(b);
      expect(slots.valuesChanged).toBe(false);
      slots.commitRender();

      slots.beginRender();
      slots.set(a);
      slots.set({ n: 2 }); // equal shape, new object
      expect(slots.valuesChanged).toBe(true);
      slots.commitRender();

      slots.beginRender();
      slots.set(a);
      expect(slots.valuesChanged).toBe(true); // count shrank
    });

    test("primitives compare by value", () => {
      const slots = new RenderSlots();
      slots.beginRender();
      slots.set("x");
      slots.set(3);
      slots.commitRender();
      slots.beginRender();
      slots.set("x");
      slots.set(3);
      expect(slots.valuesChanged).toBe(false);
    });

    test("the same store object written to in place counts as changed", () => {
      const state = new FezBase().fezReactiveStore({ user: { name: "Ann" } }, () => {});
      const slots = new RenderSlots();
      slots.beginRender();
      slots.set(state.user);
      slots.commitRender();
      slots.beginRender();
      slots.set(state.user);
      expect(slots.valuesChanged).toBe(false);
      slots.commitRender();

      state.user.name = "Bob";
      slots.beginRender();
      slots.set(state.user);
      expect(slots.valuesChanged).toBe(true);
    });
  });

  describe("handlers (loop closures)", () => {
    test("keys are positional, a commit replaces the previous render's handlers", () => {
      const slots = new RenderSlots();
      const f0 = () => 0, f1 = () => 1, f0b = () => 10;

      slots.beginRender();
      expect(slots.setHandler(f0)).toBe(0);
      expect(slots.setHandler(f1)).toBe(1);
      slots.commitRender();
      expect(slots.handler(0)).toBe(f0);
      expect(slots.handler(1)).toBe(f1);

      slots.beginRender();
      slots.setHandler(f0b);
      slots.commitRender();
      expect(slots.handler(0)).toBe(f0b);
      expect(slots.handler(1)).toBeUndefined();
    });

    test("commitRender without beginRender is a no-op", () => {
      const slots = new RenderSlots();
      slots.beginRender();
      slots.setHandler(() => {});
      slots.commitRender();
      slots.commitRender();
      expect(slots.handler(0)).toBeDefined();
    });
  });

  test("clear() drops everything", () => {
    const slots = new RenderSlots();
    slots.beginRender();
    slots.set({});
    slots.setHandler(() => {});
    slots.commitRender();
    slots.clear();
    expect(slots.value(0)).toBeUndefined();
    expect(slots.handler(0)).toBeUndefined();
    expect(slots.valuesChanged).toBe(false);
  });
});

import { test, expect } from 'bun:test';
import FezBase from '../src/fez/instance.js';

// Methods are bound at mount so `this.method` can be handed out as a callback.
// The method list is collected once per class; FezBase's internal fez* methods
// are left unbound (Fez only calls them as methods).

class Base extends FezBase {
  hello() {
    return `hello ${this.who}`;
  }

  fezOwn() {
    return this.who;
  }
}

class Child extends Base {
  hello() {
    return `child ${this.who}`;
  }
}

const mount = (Klass, who) => {
  const fez = new Klass();
  fez.who = who;
  fez.fezRegisterBindMethods();
  return fez;
};

test('own, inherited and overridden methods keep this when detached', () => {
  const { hello, fezOwn, attr } = mount(Base, 'a');
  expect(hello()).toBe('hello a');
  // a component's own fez* method is bound like any other
  expect(fezOwn()).toBe('a');
  expect(typeof attr).toBe('function');

  const child = mount(Child, 'b');
  const detached = child.hello;
  expect(detached()).toBe('child b');
  // a second instance of a class gets its own bound functions
  const other = mount(Child, 'c');
  expect(other.hello()).toBe('child c');
  expect(other.hello).not.toBe(child.hello);
});

test("public FezBase methods are bound, FezBase's internal fez* methods are not", () => {
  const fez = mount(Base, 'a');
  expect(Object.hasOwn(fez, 'attr')).toBe(true);
  expect(Object.hasOwn(fez, 'refresh')).toBe(true);
  expect(Object.hasOwn(fez, 'fezRender')).toBe(false);
  expect(Object.hasOwn(fez, 'fezOwn')).toBe(true);
});

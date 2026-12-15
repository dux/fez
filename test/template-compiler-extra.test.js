import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { Window } from "happy-dom";
import createTemplateCompiler from "../src/fez/lib/template-compiler.js";
import { htmlAttr, styleProp } from "../src/fez/lib/attrs.js";
import { decodeExpressionEntities } from "../src/fez/lib/template-compiler-lib.js";
import RenderSlots from "../src/fez/lib/render-slots.js";

// Setup happy-dom globals (scoped to this test file)
let window, document;

// Mock Fez for template tests
const mockUtil = {
  htmlAttr: (name, value) => htmlAttr(name, value, mockUtil.htmlEscape),
  styleProp,
  fnv1: (t) => String(t),
  jsEscape: (v) => (v == null ? "" : JSON.stringify(String(v)).slice(1, -1).replace(/['`$]/g, "\\$&")),
  htmlEscape: (str) => {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  },
  toPairs: (c) => {
    if (Array.isArray(c)) return c.map((v, i) => [v, i]);
    if (c && typeof c === "object") return Object.entries(c);
    return [];
  },
  isTruthy: (v) => {
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === "object") return Object.keys(v).length > 0;
    return !!v;
  },
};
const MockFez = { util: mockUtil, _: {} };

// Render slots for loop handlers, same class the instance uses
const createMockFezGlobals = () => new RenderSlots();

// Save original globals
let originalWindow, originalDocument, originalFez;

beforeAll(() => {
  originalWindow = global.window;
  originalDocument = global.document;
  originalFez = global.Fez;

  window = new Window();
  document = window.document;
  global.document = document;
  global.window = window;
  global.Fez = MockFez;
});

afterAll(() => {
  // Restore original globals
  global.window = originalWindow;
  global.document = originalDocument;
  global.Fez = originalFez;
});

// Helper to render template and get HTML (strips auto-generated internal key markers)
function render(template, ctx) {
  const tpl = createTemplateCompiler(template);
  const fezGlobals = createMockFezGlobals();
  fezGlobals.beginRender();
  return tpl({ ...ctx, Fez: MockFez, UID: 999, fezGlobals }).replace(
    / fez-key="[^"]*"/g,
    "",
  );
}

function renderWithGlobals(template, ctx, fezGlobals = createMockFezGlobals()) {
  const tpl = createTemplateCompiler(template);
  const renderCtx = { ...ctx, Fez: MockFez, UID: 999, fezGlobals };
  fezGlobals.beginRender();
  const html = tpl(renderCtx).replace(/ fez-key="[^"]*"/g, "");
  fezGlobals.commitRender();
  return { html, fezGlobals, ctx: renderCtx, tpl };
}

// Helper that preserves generated key markers for key-specific tests
function renderWithKeys(template, ctx) {
  const tpl = createTemplateCompiler(template);
  const fezGlobals = createMockFezGlobals();
  fezGlobals.beginRender();
  return tpl({ ...ctx, Fez: MockFez, UID: 999, fezGlobals });
}

describe("template compiler", () => {
  describe("basic rendering", () => {
    test("renders simple element", () => {
      const html = render("<div>Hello</div>", { state: {}, props: {} });
      expect(html).toBe("<div>Hello</div>");
    });

    test("renders expression", () => {
      const html = render("<div>{state.name}</div>", {
        state: { name: "World" },
        props: {},
      });
      expect(html).toBe("<div>World</div>");
    });

    test("escapes HTML in expressions", () => {
      const html = render("<div>{state.text}</div>", {
        state: { text: "<script>alert(1)</script>" },
        props: {},
      });
      expect(html).toBe("<div>&lt;script&gt;alert(1)&lt;/script&gt;</div>");
    });
  });

  describe("conditionals", () => {
    test("renders #if when true", () => {
      const html = render("{#if state.show}<span>Visible</span>{/if}", {
        state: { show: true },
        props: {},
      });
      expect(html).toBe("<span>Visible</span>");
    });

    test("does not render #if when false", () => {
      const html = render("{#if state.show}<span>Visible</span>{/if}", {
        state: { show: false },
        props: {},
      });
      expect(html).toBe("");
    });

    test("renders #if with else", () => {
      const html = render(
        "{#if state.show}<span>Yes</span>{:else}<span>No</span>{/if}",
        { state: { show: false }, props: {} },
      );
      expect(html).toBe("<span>No</span>");
    });

    test("renders #if with else when true", () => {
      const html = render(
        "{#if state.show}<span>Yes</span>{:else}<span>No</span>{/if}",
        { state: { show: true }, props: {} },
      );
      expect(html).toBe("<span>Yes</span>");
    });

    test("renders nested elements inside #if", () => {
      const html = render(
        '<div class="outer">{#if state.kind === \'classic\'}<div class="classic">Classic</div>{:else}<div class="track"><div class="circle"></div></div>{/if}<span class="label">Label</span></div>',
        { state: { kind: "toggle" }, props: {} },
      );
      expect(html).toContain('<div class="outer">');
      expect(html).toContain('<div class="track">');
      expect(html).toContain('<span class="label">Label</span>');
      expect(html).not.toContain('<div class="classic">');
    });

    test("renders #unless when false", () => {
      const html = render(
        "{#unless state.hidden}<span>Visible</span>{/unless}",
        { state: { hidden: false }, props: {} },
      );
      expect(html).toBe("<span>Visible</span>");
    });

    test("does not render #unless when true", () => {
      const html = render(
        "{#unless state.hidden}<span>Visible</span>{/unless}",
        { state: { hidden: true }, props: {} },
      );
      expect(html).toBe("");
    });
  });

  describe("loops", () => {
    test("renders #each", () => {
      const html = render("{#each state.items as item}<li>{item}</li>{/each}", {
        state: { items: ["a", "b", "c"] },
        props: {},
      });
      expect(html).toBe("<li>a</li><li>b</li><li>c</li>");
    });

    test("renders #each with index", () => {
      const html = render(
        "{#each state.items as item, idx}<li>{idx}:{item}</li>{/each}",
        { state: { items: ["a", "b"] }, props: {} },
      );
      expect(html).toBe("<li>0:a</li><li>1:b</li>");
    });

    test("renders #for", () => {
      const html = render("{#for item in state.items}<li>{item}</li>{/for}", {
        state: { items: ["x", "y"] },
        props: {},
      });
      expect(html).toBe("<li>x</li><li>y</li>");
    });

    test("renders #for with index", () => {
      const html = render(
        "{#for item, i in state.items}<li>{i}:{item}</li>{/for}",
        { state: { items: ["a", "b"] }, props: {} },
      );
      expect(html).toBe("<li>0:a</li><li>1:b</li>");
    });

    test("renders #each with :else for empty array", () => {
      const html = render(
        "{#each state.items as item}<li>{item}</li>{:else}<li>No items</li>{/each}",
        { state: { items: [] }, props: {} },
      );
      expect(html).toBe("<li>No items</li>");
    });

    test("renders #each without :else when array has items", () => {
      const html = render(
        "{#each state.items as item}<li>{item}</li>{:else}<li>No items</li>{/each}",
        { state: { items: ["a", "b"] }, props: {} },
      );
      expect(html).toBe("<li>a</li><li>b</li>");
    });

    test("renders #for with :else for empty array", () => {
      const html = render(
        "{#for item in state.items}<li>{item}</li>{:else}<li>Empty</li>{/for}",
        { state: { items: [] }, props: {} },
      );
      expect(html).toBe("<li>Empty</li>");
    });

    test("renders #each with object", () => {
      const html = render(
        "{#each state.obj as key, value, idx}<li>{idx}:{key}={value}</li>{/each}",
        { state: { obj: { a: 1, b: 2 } }, props: {} },
      );
      expect(html).toBe("<li>0:a=1</li><li>1:b=2</li>");
    });
  });

  describe("raw HTML", () => {
    test("renders @html without escaping", () => {
      const html = render("<div>{@html state.content}</div>", {
        state: { content: "<b>Bold</b>" },
        props: {},
      });
      expect(html).toBe("<div><b>Bold</b></div>");
    });
  });

  describe("dynamic classes", () => {
    test("renders conditional class", () => {
      let html = render(
        "<div class=\"box {state.active ? 'active' : ''}\"></div>",
        { state: { active: true }, props: {} },
      );
      expect(html).toContain("active");

      html = render(
        "<div class=\"box {state.active ? 'active' : ''}\"></div>",
        { state: { active: false }, props: {} },
      );
      expect(html).not.toContain("active");
    });

    test("renders multiple conditional classes", () => {
      const html = render(
        "<div class=\"btn {state.primary ? 'primary' : ''} {state.disabled ? 'disabled' : ''}\"></div>",
        { state: { primary: true, disabled: false }, props: {} },
      );
      expect(html).toContain("primary");
      expect(html).not.toContain("disabled");
    });

    test("class:name={expr} directive - truthy", () => {
      const html = render(
        '<span class="btn" class:active={state.on}>Click</span>',
        { state: { on: true }, props: {} },
      );
      expect(html).toContain("active");
      expect(html).toContain("btn");
    });

    test("class:name={expr} directive - falsy", () => {
      const html = render(
        '<span class="btn" class:active={state.on}>Click</span>',
        { state: { on: false }, props: {} },
      );
      expect(html).not.toContain("active");
      expect(html).toContain("btn");
    });

    test("class:name={expr} with comparison expression", () => {
      const html = render(
        '<span class="btn" class:active={String(state.key) === String(state.value)}>Go</span>',
        { state: { key: "a", value: "a" }, props: {} },
      );
      expect(html).toContain("active");
    });

    test("multiple class: directives on one element", () => {
      const html = render(
        '<div class="box" class:active={state.on} class:hidden={state.hide}>X</div>',
        { state: { on: true, hide: false }, props: {} },
      );
      expect(html).toContain("active");
      expect(html).not.toContain("hidden");
      expect(html).toContain("box");
    });

    test("class:name={expr} without existing class attribute", () => {
      const html = render(
        "<div class:active={state.on}>X</div>",
        { state: { on: true }, props: {} },
      );
      expect(html).toContain("active");
    });

    test("class:name with quoted expression", () => {
      const html = render(
        '<div class="btn" class:selected="state.on">X</div>',
        { state: { on: true }, props: {} },
      );
      expect(html).toContain("selected");
    });
  });

  describe("mixed content", () => {
    test("renders loop inside conditional", () => {
      const html = render(
        "{#if state.show}{#each state.items as item}<li>{item}</li>{/each}{/if}",
        { state: { show: true, items: ["a", "b"] }, props: {} },
      );
      expect(html).toBe("<li>a</li><li>b</li>");
    });

    test("renders conditional inside loop", () => {
      const html = render(
        "{#each state.users as user}{#if user.active}<span>{user.name}</span>{/if}{/each}",
        {
          state: {
            users: [
              { name: "Alice", active: true },
              { name: "Bob", active: false },
            ],
          },
          props: {},
        },
      );
      expect(html).toBe("<span>Alice</span>");
    });
  });

  describe("HTML entity decoding", () => {
    // Source strings are taken as written; only template source read back from
    // the DOM goes through decodeExpressionEntities (compile.js, fez-inline)
    test("keeps entities in text, decodes none in source strings", () => {
      const html = render("<code>&lt;img onerror=x&gt;</code>", { state: {}, props: {} });
      expect(html).toBe("<code>&lt;img onerror=x&gt;</code>");
    });

    test("decodeExpressionEntities decodes inside expressions only", () => {
      const source = '<p title="a &amp; b">&lt;b&gt; {state.n &gt; 5 &amp;&amp; "big"}</p>';
      expect(decodeExpressionEntities(source)).toBe('<p title="a &amp; b">&lt;b&gt; {state.n > 5 && "big"}</p>');
      const html = render(decodeExpressionEntities('<div>{state.n &gt; 5 ? "big" : "small"}</div>'), {
        state: { n: 10 },
        props: {},
      });
      expect(html).toBe("<div>big</div>");
    });

    test("decodeExpressionEntities decodes quoted :prop, class: and style: values", () => {
      const source =
        '<x-a :big="n &gt; 2 &amp;&amp; m &lt; 1" class:on=\'n &gt;= 3\' style:width="n &lt;= 1 ? &quot;0&quot; : 0" title="a &gt; b"></x-a>';
      expect(decodeExpressionEntities(source)).toBe(
        '<x-a :big="n > 2 && m < 1" class:on=\'n >= 3\' style:width="n <= 1 ? &quot;0&quot; : 0" title="a &gt; b"></x-a>',
      );
    });

    test("decodeExpressionEntities leaves script and style bodies alone", () => {
      const source = "<script>const s = '&amp;' + {a: 1}</script>{x &amp;&amp; y}";
      expect(decodeExpressionEntities(source)).toBe("<script>const s = '&amp;' + {a: 1}</script>{x && y}");
    });
  });

  describe("self-closing custom elements", () => {
    test("converts self-closing custom element to paired tags", () => {
      const html = render('<ui-icon name="foo" />', { state: {}, props: {} });
      expect(html).toBe('<ui-icon name="foo"></ui-icon>');
    });

    test("converts custom element without space before />", () => {
      const html = render('<my-component attr="value"/>', {
        state: {},
        props: {},
      });
      expect(html).toBe('<my-component attr="value"></my-component>');
    });

    test("does not convert standard void elements", () => {
      const html = render('<input type="text" /><br />', {
        state: {},
        props: {},
      });
      expect(html).toBe('<input type="text" /><br />');
    });

    test("handles custom element with expression", () => {
      const html = render("<ui-icon name={state.icon} />", {
        state: { icon: "star" },
        props: {},
      });
      expect(html).toBe('<ui-icon name="star"></ui-icon>');
    });

    test("converts self-closing slot to paired tags", () => {
      const html = render("<div><slot /></div>", { state: {}, props: {} });
      expect(html).toBe("<div><slot></slot></div>");
    });

    test("handles arrow function (=>) in attribute", () => {
      const html = render(
        '<ui-icon name="power" onclick="doStuff(()=>redirect())" />',
        { state: {}, props: {} },
      );
      expect(html).toBe(
        '<ui-icon name="power" onclick="doStuff(()=>redirect())"></ui-icon>',
      );
    });

    test("handles multiple => in attribute", () => {
      const html = render(
        '<ui-icon onclick="fetch().then(r=>r.json()).then(d=>console.log(d))" />',
        { state: {}, props: {} },
      );
      expect(html).toBe(
        '<ui-icon onclick="fetch().then(r=>r.json()).then(d=>console.log(d))"></ui-icon>',
      );
    });

    test("multiple self-closing tags with => in first do not swallow siblings", () => {
      const html = render(
        '<ui-icon onclick="()=>go()" /><ui-badge name="x" /><span>text</span>',
        { state: {}, props: {} },
      );
      expect(html).toBe(
        '<ui-icon onclick="()=>go()"></ui-icon><ui-badge name="x"></ui-badge><span>text</span>',
      );
    });

    test("does not expand regular opening custom element tag", () => {
      const html = render("<my-app>content</my-app>", { state: {}, props: {} });
      expect(html).toBe("<my-app>content</my-app>");
    });
  });

  describe("attribute value quoting", () => {
    test("quotes attribute values with expressions", () => {
      const html = render("<input value={state.val} />", {
        state: { val: "test" },
        props: {},
      });
      expect(html).toBe('<input value="test" />');
    });

    test("quotes empty attribute values", () => {
      const html = render("<input value={state.val} />", {
        state: { val: "" },
        props: {},
      });
      expect(html).toBe('<input value="" />');
    });

    test("quotes attribute values with special chars", () => {
      const html = render("<input value={state.val} />", {
        state: { val: "hello world" },
        props: {},
      });
      expect(html).toBe('<input value="hello world" />');
    });

    test("quotes class attribute with expression", () => {
      const html = render("<div class={state.cls}></div>", {
        state: { cls: "foo bar" },
        props: {},
      });
      expect(html).toBe('<div class="foo bar"></div>');
    });
  });

  describe("arrow function event handlers", () => {
    test("transforms simple arrow function in onclick", () => {
      const html = render("<button onclick={() => test()}>Click</button>", {
        state: {},
        props: {},
      });
      expect(html).toBe('<button onclick="fez.test()">Click</button>');
    });

    test("transforms arrow function with event param", () => {
      const html = render(
        "<button onclick={(e) => handleClick(e)}>Click</button>",
        { state: {}, props: {} },
      );
      expect(html).toBe(
        '<button onclick="fez.handleClick(event)">Click</button>',
      );
    });

    test("transforms arrow function with loop variable", () => {
      const html = render(
        "{#each state.items as item, index}<button onclick={() => remove(index)}>X</button>{/each}",
        { state: { items: ["a", "b"] }, props: {} },
      );
      expect(html).toBe(
        '<button onclick="fez.remove(0)">X</button><button onclick="fez.remove(1)">X</button>',
      );
    });

    test("transforms arrow function with multiple loop variables using fezGlobals", () => {
      const html = render(
        "{#each state.items as item, idx}<button onclick={() => edit(item, idx)}>Edit</button>{/each}",
        { state: { items: ["foo", "bar"] }, props: {} },
      );
      // When arrow uses item vars (not just indices), it stores handler in fezGlobals
      // This ensures the item reference is captured at render time
      expect(html).toBe(
        '<button onclick="Fez(999).fezGlobals.handler(0)(event)">Edit</button><button onclick="Fez(999).fezGlobals.handler(1)(event)">Edit</button>',
      );
    });

    test("stores object loop item in fezGlobals for onclick handler", () => {
      // This is the key fix: when removeTag(tag) is called, tag is an object from the loop
      // It must be stored in fezGlobals so the correct object reference is used at click time
      const tags = [
        { id: 1, name: "js" },
        { id: 2, name: "css" },
      ];
      const html = render(
        "{#each state.tags as tag}<span onclick={() => removeTag(tag)}>{tag.name}</span>{/each}",
        { state: { tags }, props: {} },
      );
      // Each button should reference fezGlobals with a unique key
      expect(html).toBe(
        '<span onclick="Fez(999).fezGlobals.handler(0)(event)">js</span><span onclick="Fez(999).fezGlobals.handler(1)(event)">css</span>',
      );
    });

    test("captured object handlers are persistent across repeated calls", () => {
      const calls = [];
      const task = { id: 1, title: "Ship" };
      const { html, fezGlobals } = renderWithGlobals(
        "{#each state.tasks as task}<button onclick={() => editTask(task)}>Edit</button>{/each}",
        {
          state: { tasks: [task] },
          props: {},
          editTask(value) {
            calls.push(value);
          },
        },
      );

      expect(html).toBe(
        '<button onclick="Fez(999).fezGlobals.handler(0)(event)">Edit</button>',
      );

      const handler = fezGlobals.handler(0);
      handler(new Event("click"));
      handler(new Event("click"));

      expect(calls).toEqual([task, task]);
      expect(fezGlobals.handler(0)).toBe(handler);
    });

    test("captured handler keys are stable and stale handlers are cleaned up", () => {
      const calls = [];
      const first = { id: 1, title: "First" };
      const second = { id: 2, title: "Second" };
      const fezGlobals = createMockFezGlobals();
      const template =
        "{#each state.tasks as task}<button onclick={() => editTask(task)}>Edit</button>{/each}";

      const firstRender = renderWithGlobals(
        template,
        {
          state: { tasks: [first, second] },
          props: {},
          editTask(value) {
            calls.push(value);
          },
        },
        fezGlobals,
      );

      const secondRender = renderWithGlobals(
        template,
        {
          state: { tasks: [second] },
          props: {},
          editTask(value) {
            calls.push(value);
          },
        },
        fezGlobals,
      );

      expect(firstRender.html).toContain("handler(0)");
      expect(firstRender.html).toContain("handler(1)");
      expect(secondRender.html).toBe(
        '<button onclick="Fez(999).fezGlobals.handler(0)(event)">Edit</button>',
      );
      expect(fezGlobals.handler(1)).toBeUndefined();

      fezGlobals.handler(0)(new Event("click"));
      expect(calls).toEqual([second]);
    });

    test("index-only handlers do not use fezGlobals", () => {
      // When only using index (primitive), we can inline it directly
      const html = render(
        "{#each state.items as item, i}<button onclick={() => remove(i)}>X</button>{/each}",
        { state: { items: ["a", "b", "c"] }, props: {} },
      );
      // Index is inlined directly, no fezGlobals needed
      expect(html).toBe(
        '<button onclick="fez.remove(0)">X</button><button onclick="fez.remove(1)">X</button><button onclick="fez.remove(2)">X</button>',
      );
    });

    test("does not prefix global functions", () => {
      const html = render(
        '<button onclick={() => console.log("test")}>Log</button>',
        { state: {}, props: {} },
      );
      // Inner quotes are escaped for HTML attribute
      expect(html).toBe(
        '<button onclick="console.log(&quot;test&quot;)">Log</button>',
      );
    });

    test("transforms onchange handler", () => {
      const html = render(
        "<input onchange={(e) => setValue(e.target.value)} />",
        { state: {}, props: {} },
      );
      expect(html).toBe(
        '<input onchange="fez.setValue(event.target.value)" />',
      );
    });
  });

  describe("boolean attributes in templates", () => {
    test("checked={false} leaves the attribute out", () => {
      const html = render('<input type="checkbox" checked={state.on} />', {
        state: { on: false },
        props: {},
      });
      expect(html).not.toContain("checked");
    });

    test('checked={true} renders checked=""', () => {
      const html = render('<input type="checkbox" checked={state.on} />', {
        state: { on: true },
        props: {},
      });
      expect(html).toContain('checked=""');
    });

    test("checked={null} leaves the attribute out", () => {
      const html = render('<input type="checkbox" checked={state.on} />', {
        state: { on: null },
        props: {},
      });
      expect(html).not.toContain("checked");
    });

    test("hidden={false} leaves the attribute out, aria-expanded={false} says false", () => {
      const html = render("<div hidden={state.off} aria-expanded={state.off}>x</div>", {
        state: { off: false },
        props: {},
      });
      expect(html).not.toContain("hidden");
      expect(html).toContain('aria-expanded="false"');
    });

    test("undefined drops any attribute, a string with spaces stays quoted", () => {
      const html = render("<a data-x={state.none} title={state.t}>x</a>", {
        state: { t: "a b" },
        props: {},
      });
      expect(html).not.toContain("data-x");
      expect(html).toContain('title="a b"');
    });
  });

  describe("auto key injection", () => {
    test("injects sequential keys on static elements", () => {
      const html = renderWithKeys("<div>A</div><span>B</span><p>C</p>", {
        state: {},
        props: {},
      });
      expect(html).toContain('fez-key="0"');
      expect(html).toContain('fez-key="1"');
      expect(html).toContain('fez-key="2"');
      expect(html).not.toContain(' key="');
    });

    test("keys are stable across re-renders with {#if}", () => {
      const htmlTrue = renderWithKeys(
        '{#if state.show}<div class="overlay">X</div>{/if}<div class="button">B</div>',
        { state: { show: true }, props: {} },
      );
      const htmlFalse = renderWithKeys(
        '{#if state.show}<div class="overlay">X</div>{/if}<div class="button">B</div>',
        { state: { show: false }, props: {} },
      );
      // Button key must be the same in both renders
      const btnKeyTrue = htmlTrue.match(/class="button"[^>]*fez-key="(\d+)"/);
      const btnKeyFalse = htmlFalse.match(/class="button"[^>]*fez-key="(\d+)"/);
      expect(btnKeyTrue[1]).toBe(btnKeyFalse[1]);
    });

    test("loop elements get dynamic keys with index", () => {
      const html = renderWithKeys(
        "{#each state.items as item}<li>{item}</li>{/each}",
        { state: { items: ["a", "b", "c"] }, props: {} },
      );
      expect(html).toContain('fez-key="0-0"');
      expect(html).toContain('fez-key="0-1"');
      expect(html).toContain('fez-key="0-2"');
      expect(html).not.toContain(' key="');
    });

    test("loop with explicit index variable", () => {
      const html = renderWithKeys(
        "{#each state.items as item, idx}<li>{item}</li>{/each}",
        { state: { items: ["x", "y"] }, props: {} },
      );
      expect(html).toContain('fez-key="0-0"');
      expect(html).toContain('fez-key="0-1"');
      expect(html).not.toContain(' key="');
    });

    test("nested implicit loops get unique generated keys", () => {
      const html = renderWithKeys(
        "{#for row in state.rows}{#for color in row}<span>{color}</span>{/for}{/for}",
        { state: { rows: [["red", "green"], ["blue", "gold"]] }, props: {} },
      );
      const keys = [...html.matchAll(/fez-key="([^"]+)"/g)].map((m) => m[1]);
      expect(keys).toHaveLength(4);
      expect(new Set(keys).size).toBe(4);
    });

    test("preserves user-provided key", () => {
      const html = renderWithKeys(
        '{#each state.items as item}<div key="{item}">X</div>{/each}',
        { state: { items: ["foo", "bar"] }, props: {} },
      );
      expect(html).toContain('key="foo"');
      expect(html).toContain('key="bar"');
      expect(html).not.toContain('fez-key=');
    });
  });
});

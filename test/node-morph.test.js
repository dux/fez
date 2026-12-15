import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { Window } from "happy-dom";
import { FezBase } from "../src/fez.js";

// Stand-in instances borrow the real props hand-off the morph calls on a preserved child.
const fezApplyProps = FezBase.prototype.fezApplyProps;

// Use the Fez instance loaded by test/setup.js. Only override `document`
// so Fez's runtime resolves a real DOM at call time. Do NOT replace
// `global.window` - other test files read `globalThis.window.Fez` from setup.js.
let document;
let Fez;
let originalDocument;

beforeAll(() => {
  originalDocument = global.document;
  const happyWindow = new Window();
  document = happyWindow.document;
  global.document = document;
  // Use globalThis.window.Fez - some tests clobber globalThis.Fez directly,
  // but globalThis.window.Fez is the canonical reference set by setup.js.
  Fez = globalThis.window.Fez;
});

afterAll(() => {
  global.document = originalDocument;
});

function makeTarget(tag, html) {
  const el = document.createElement(tag);
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

// Serialize source HTML the same way the differ sees new placeholders
// (parse -> outerHTML), so fake _fezSignature snapshots are byte-equal.
function sourceSignature(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.firstElementChild.outerHTML;
}

describe("Fez.nodeMorph - HTML string input", () => {
  test("morphs children when src has matching root tag", () => {
    const target = makeTarget("ul", "<li>a</li><li>b</li>");
    Fez.nodeMorph(target, "<ul><li>x</li><li>y</li></ul>");
    expect(target.innerHTML).toBe("<li>x</li><li>y</li>");
    target.remove();
  });

  test("treats src as children when root tag does not match", () => {
    const target = makeTarget("ul", "<li>a</li>");
    Fez.nodeMorph(target, "<li>x</li><li>y</li>");
    expect(target.innerHTML).toBe("<li>x</li><li>y</li>");
    target.remove();
  });

  test("unwraps matching root with surrounding whitespace", () => {
    const target = makeTarget("ul", "<li>a</li>");
    Fez.nodeMorph(target, "\n  <ul><li>x</li></ul>\n");
    expect(target.innerHTML).toBe("<li>x</li>");
    target.remove();
  });

  test("preserves child element identity across morph", () => {
    const target = makeTarget("ul", "<li>a</li><li>b</li>");
    const liA = target.children[0];
    liA._marker = "A";
    Fez.nodeMorph(target, "<li>A-new</li><li>B-new</li>");
    expect(target.children[0]._marker).toBe("A");
    expect(target.children[0].textContent).toBe("A-new");
    target.remove();
  });

  test("does not touch target's own attributes", () => {
    const target = makeTarget("div", "<p>hi</p>");
    target.setAttribute("data-keep", "yes");
    target.className = "outer";
    Fez.nodeMorph(target, "<p>bye</p>");
    expect(target.getAttribute("data-keep")).toBe("yes");
    expect(target.className).toBe("outer");
    expect(target.innerHTML).toBe("<p>bye</p>");
    target.remove();
  });

  test("fez-keep works through public API", () => {
    const target = makeTarget(
      "div",
      '<div fez-keep="k">orig</div><span>tail</span>',
    );
    target.querySelector("[fez-keep]")._marker = "kept";
    Fez.nodeMorph(target, '<span>new-tail</span><div fez-keep="k">new</div>');
    const kept = target.querySelector("[fez-keep]");
    expect(kept._marker).toBe("kept");
    expect(kept.textContent).toBe("orig");
    target.remove();
  });
});

describe("Fez.nodeMorph - Element input", () => {
  test("uses element directly when tag matches", () => {
    const target = makeTarget("ul", "<li>a</li>");
    const src = document.createElement("ul");
    src.innerHTML = "<li>x</li><li>y</li>";
    Fez.nodeMorph(target, src);
    expect(target.innerHTML).toBe("<li>x</li><li>y</li>");
    target.remove();
  });

  test("wraps element when tag does not match", () => {
    const target = makeTarget("ul", "<li>a</li>");
    const src = document.createElement("li");
    src.textContent = "only";
    Fez.nodeMorph(target, src);
    expect(target.innerHTML).toBe("<li>only</li>");
    target.remove();
  });
});

describe("Fez.nodeMorph - DocumentFragment input", () => {
  test("treats fragment children as new children of target", () => {
    const target = makeTarget("ul", "<li>a</li>");
    const frag = document.createDocumentFragment();
    const li1 = document.createElement("li");
    li1.textContent = "x";
    const li2 = document.createElement("li");
    li2.textContent = "y";
    frag.appendChild(li1);
    frag.appendChild(li2);
    Fez.nodeMorph(target, frag);
    expect(target.innerHTML).toBe("<li>x</li><li>y</li>");
    target.remove();
  });
});

describe("Fez.nodeMorph - sibling fez components", () => {
  test("preserves all sibling fez components in a loop (regression)", () => {
    // Register a fake fez component tag so fezDescribeNew recognizes it.
    Fez.index.ensure("test-img");

    const target = makeTarget("div", "");

    // Three mounted siblings, each with unique UID + auto-injected key.
    for (let i = 0; i < 3; i++) {
      const el = document.createElement("test-img");
      el.classList.add("fez", "test-img-fez");
      el.setAttribute("key", `0-0-${i}`);
      el.setAttribute("src", `img-${i}.jpg`);
      el.fez = { UID: 1000 + i, _destroyed: false, props: {}, onRefresh: () => {}, fezApplyProps };
      el._marker = `M${i}`;
      target.appendChild(el);
    }

    // New template renders the same three siblings (different src).
    Fez.nodeMorph(
      target,
      '<test-img class="test-img-fez" key="0-0-0" src="new-0.jpg"></test-img>' +
        '<test-img class="test-img-fez" key="0-0-1" src="new-1.jpg"></test-img>' +
        '<test-img class="test-img-fez" key="0-0-2" src="new-2.jpg"></test-img>',
    );

    expect(target.children.length).toBe(3);
    expect(target.children[0]._marker).toBe("M0");
    expect(target.children[1]._marker).toBe("M1");
    expect(target.children[2]._marker).toBe("M2");

    target.remove();
  });
});

describe("Fez.nodeMorph - unkeyed sibling fez components", () => {
  test("pjax-style: 1 mounted + N new siblings without key=", () => {
    // Pjax payload renders raw <my-comp> tags with no key=. The old instance
    // has different attrs (ref=) than every placeholder, so strict signature
    // identity destroys it and all 5 placeholders insert fresh.
    Fez.index.ensure("test-card");

    const target = makeTarget("div", "");
    const old = document.createElement("test-card");
    old.classList.add("fez", "test-card-fez");
    old.setAttribute("ref", "old-ref");
    old._fezSignature = sourceSignature('<test-card ref="old-ref"></test-card>');

    let destroyed = false;
    old.fez = {
      UID: 9000,
      _destroyed: false,
      fezApplyProps,
      props: {},
      onRefresh: () => {},
      fezOnDestroy: () => {
        destroyed = true;
      },
    };
    old._marker = "OLD";
    target.appendChild(old);

    const html = Array.from({ length: 5 }, (_, i) =>
      `<test-card ref="r-${i}"></test-card>`,
    ).join("");
    Fez.nodeMorph(target, html);

    expect(target.children.length).toBe(5);
    expect(destroyed).toBe(true);
    expect(Array.from(target.children).some((c) => c._marker === "OLD")).toBe(false);
    target.remove();
  });

  test("preserves repeated old siblings through shared class alias", () => {
    Fez.index.ensure("test-card-alias");

    const target = makeTarget("div", "");
    for (let i = 0; i < 3; i++) {
      const old = document.createElement("test-card-alias");
      old.classList.add("fez", "test-card-alias-fez");
      old._fezSignature = sourceSignature("<test-card-alias></test-card-alias>");
      old.fez = { UID: 9100 + i, _destroyed: false, props: {}, onRefresh: () => {}, fezApplyProps };
      old._marker = `OLD-${i}`;
      target.appendChild(old);
    }

    Fez.nodeMorph(
      target,
      "<test-card-alias></test-card-alias>" +
        "<test-card-alias></test-card-alias>" +
        "<test-card-alias></test-card-alias>",
    );

    expect(target.children[0]._marker).toBe("OLD-0");
    expect(target.children[1]._marker).toBe("OLD-1");
    expect(target.children[2]._marker).toBe("OLD-2");
    target.remove();
  });

  test("preserves a mounted <name>-fez wrapper against a raw server tag", () => {
    // Mounted roots are a plain wrapper (div) carrying `fez <name>-fez`; server
    // HTML carries the raw custom tag. Only the name links the two.
    Fez.index.ensure("test-wrap-card");

    const target = makeTarget("div", "");
    const old = document.createElement("div");
    old.classList.add("fez", "test-wrap-card-fez");
    old._fezSignature = sourceSignature('<test-wrap-card title="a"></test-wrap-card>');
    old.fez = { UID: 9150, fezName: "test-wrap-card", _destroyed: false, props: {}, onRefresh: () => {}, fezApplyProps };
    old._marker = "OLD";
    target.appendChild(old);

    Fez.nodeMorph(target, '<test-wrap-card title="a"></test-wrap-card>');

    expect(target.children[0]._marker).toBe("OLD");
    target.remove();
  });

  test("does not preserve unkeyed component when slot content changes", () => {
    Fez.index.ensure("test-slot-card");

    const target = makeTarget("div", "");
    const old = document.createElement("test-slot-card");
    old.classList.add("fez", "test-slot-card-fez");
    old._marker = "OLD";

    let destroyed = false;
    old.fez = {
      UID: 9300,
      _destroyed: false,
      fezApplyProps,
      props: {},
      onRefresh: () => {},
      fezOnDestroy: () => {
        destroyed = true;
        old.fez._destroyed = true;
      },
    };
    old._fezSignature = sourceSignature(
      "<test-slot-card><span>Old</span></test-slot-card>",
    );
    target.appendChild(old);

    Fez.nodeMorph(target, "<test-slot-card><span>New</span></test-slot-card>");

    expect(target.children.length).toBe(1);
    expect(target.firstElementChild).not.toBe(old);
    expect(target.firstElementChild.textContent).toBe("New");
    expect(destroyed).toBe(true);
    target.remove();
  });

  test("preserves unkeyed component when source is unchanged", () => {
    Fez.index.ensure("test-slot-card-same");

    const target = makeTarget("div", "");
    const old = document.createElement("test-slot-card-same");
    old.classList.add("fez", "test-slot-card-same-fez");
    old._marker = "OLD";
    old.fez = {
      UID: 9301,
      _destroyed: false,
      fezApplyProps,
      props: {},
      onRefresh: () => {},
    };
    old._fezSignature = sourceSignature(
      "<test-slot-card-same><span>Same</span></test-slot-card-same>",
    );
    target.appendChild(old);

    Fez.nodeMorph(
      target,
      "<test-slot-card-same><span>Same</span></test-slot-card-same>",
    );

    expect(target.children.length).toBe(1);
    expect(target.firstElementChild).toBe(old);
    expect(target.firstElementChild._marker).toBe("OLD");
    target.remove();
  });

  test("keyed component rewrites when slot content changes", () => {
    // Loop fez-key / key= must not keep stale light-DOM children (ui-label STEP→PDF bug)
    Fez.index.ensure("test-slot-card-keyed");

    const target = makeTarget("div", "");
    const old = document.createElement("test-slot-card-keyed");
    old.classList.add("fez", "test-slot-card-keyed-fez");
    old.setAttribute("key", "stable");
    old._marker = "OLD";
    let destroyed = false;
    old.fez = {
      UID: 9302,
      _destroyed: false,
      fezApplyProps,
      props: {},
      onRefresh: () => {},
      fezOnDestroy: () => {
        destroyed = true;
        old.fez._destroyed = true;
      },
    };
    old._fezSignature = sourceSignature(
      '<test-slot-card-keyed key="stable"><span>Old</span></test-slot-card-keyed>',
    );
    target.appendChild(old);

    Fez.nodeMorph(
      target,
      '<test-slot-card-keyed key="stable"><span>New</span></test-slot-card-keyed>',
    );

    expect(target.children.length).toBe(1);
    expect(target.firstElementChild).not.toBe(old);
    expect(destroyed).toBe(true);
    target.remove();
  });

  test("recreates unkeyed component when attributes change", () => {
    // The ui-a case: same tag, same slot content, different href between
    // pages. Not the same thing - must go through a fresh init(), not a
    // silent preserve that leaves the component stale.
    Fez.index.ensure("test-attr-card");

    const target = makeTarget("div", "");
    const old = document.createElement("test-attr-card");
    old.classList.add("fez", "test-attr-card-fez");
    old._marker = "OLD";

    let destroyed = false;
    old.fez = {
      UID: 9310,
      _destroyed: false,
      fezApplyProps,
      props: {},
      onRefresh: () => {},
      fezOnDestroy: () => {
        destroyed = true;
        old.fez._destroyed = true;
      },
    };
    old._fezSignature = sourceSignature(
      '<test-attr-card href="/a">Link</test-attr-card>',
    );
    target.appendChild(old);

    Fez.nodeMorph(target, '<test-attr-card href="/b">Link</test-attr-card>');

    expect(target.children.length).toBe(1);
    expect(target.firstElementChild).not.toBe(old);
    expect(destroyed).toBe(true);
    target.remove();
  });

  test("fez-key preserves component when only attrs change (slot same)", () => {
    Fez.index.ensure("test-fezkey-card");

    const target = makeTarget("div", "");
    const old = document.createElement("test-fezkey-card");
    old.classList.add("fez", "test-fezkey-card-fez");
    old.setAttribute("fez-key", "nav");
    old._marker = "OLD";

    old.fez = {
      UID: 9320,
      _destroyed: false,
      fezApplyProps,
      props: { href: "/a" },
      class: {
        getProps(node) {
          const props = {};
          for (const attr of node.attributes) props[attr.name] = attr.value;
          return props;
        },
      },
      onRefresh: () => {},
      fezScheduleRender: () => {
        old._renderScheduled = true;
      },
    };
    old._fezSignature = sourceSignature(
      '<test-fezkey-card fez-key="nav" href="/a">Same</test-fezkey-card>',
    );
    target.appendChild(old);

    Fez.nodeMorph(
      target,
      '<test-fezkey-card fez-key="nav" href="/b">Same</test-fezkey-card>',
    );

    expect(target.children.length).toBe(1);
    expect(target.firstElementChild).toBe(old);
    expect(old.fez.props.href).toBe("/b");
    expect(old._renderScheduled).toBe(true);
    target.remove();
  });
});

describe("Fez.nodeMorph - fez-key on plain elements", () => {
  test("matches plain elements by fez-key attribute across reorder", () => {
    const target = makeTarget(
      "div",
      '<div fez-key="a">A</div><div fez-key="b">B</div>',
    );
    target.children[0]._marker = "A";
    target.children[1]._marker = "B";

    Fez.nodeMorph(
      target,
      '<div fez-key="b">B2</div><div fez-key="a">A2</div>',
    );

    expect(target.children[0]._marker).toBe("B");
    expect(target.children[0].textContent).toBe("B2");
    expect(target.children[1]._marker).toBe("A");
    expect(target.children[1].textContent).toBe("A2");
    target.remove();
  });
});

describe("Fez.morphdom - preserved component props", () => {
  test("preserved keyed component receives next props", () => {
    Fez.index.ensure("test-preserved-child");

    const target = makeTarget("div", "");
    const old = document.createElement("test-preserved-child");
    old.classList.add("fez", "test-preserved-child-fez");
    old.setAttribute("key", "0");

    old.fez = {
      UID: 9200,
      _destroyed: false,
      fezApplyProps,
      props: { value: "a", removed: "yes" },
      class: {
        getProps(node) {
          const props = {};
          for (const attr of node.attributes) props[attr.name] = attr.value;
          return props;
        },
      },
      onRefresh: (props) => {
        old._refreshProps = props;
      },
      fezScheduleRender: () => {
        old._renderScheduled = true;
      },
    };
    target.appendChild(old);

    Fez.nodeMorph(
      target,
      '<test-preserved-child key="0" value="b"></test-preserved-child>',
    );

    expect(target.firstElementChild).toBe(old);
    expect(old.fez.props.value).toBe("b");
    expect(old.fez.props.removed).toBeUndefined();
    expect(old._renderScheduled).toBe(true);
    expect(old._refreshProps.value).toBe("b");
    target.remove();
  });
});

describe("Fez.nodeMorph - validation", () => {
  test("errors on non-Element target", () => {
    let captured = null;
    const orig = Fez.onError;
    Fez.onError = (kind, msg) => {
      captured = { kind, msg };
    };
    Fez.nodeMorph(null, "<p>x</p>");
    Fez.onError = orig;
    expect(captured?.kind).toBe("nodeMorph");
  });

  test("errors on invalid src type", () => {
    const target = makeTarget("div", "");
    let captured = null;
    const orig = Fez.onError;
    Fez.onError = (kind, msg) => {
      captured = { kind, msg };
    };
    Fez.nodeMorph(target, 42);
    Fez.onError = orig;
    expect(captured?.kind).toBe("nodeMorph");
    target.remove();
  });
});

// ---------------------------------------------------------------------------
// Deferred removal (fez:out) - opts.removeNode and _fezLeaving ghosts
// ---------------------------------------------------------------------------

describe("nodeMorph - removeNode hook and leaving nodes", () => {
  test("removeNode is called instead of removeChild for dropped children", () => {
    const target = makeTarget("ul", "<li>a</li><li>b</li><li>c</li>");
    const removed = [];
    Fez.nodeMorph(target, "<li>a</li>", {
      removeNode: (parent, node) => {
        removed.push(node.textContent);
        parent.removeChild(node);
      },
    });
    expect(removed).toEqual(["b", "c"]);
    expect(target.innerHTML).toBe("<li>a</li>");
    target.remove();
  });

  test("removeNode still runs beforeRemove first", () => {
    const target = makeTarget("div", '<p class="fez">x</p><span>y</span>');
    const order = [];
    Fez.nodeMorph(target, "<span>y</span>", {
      beforeRemove: (n) => order.push("before:" + n.tagName),
      removeNode: (parent, n) => {
        order.push("remove:" + n.tagName);
        parent.removeChild(n);
      },
    });
    expect(order).toEqual(["before:P", "remove:P"]);
    target.remove();
  });

  test("a deferred (leaving) node is ignored by the next diff and removed later", () => {
    const target = makeTarget("ul", "<li>a</li><li>b</li>");
    const liB = target.children[1];
    const pending = [];
    const defer = (parent, node) => {
      node._fezLeaving = true;
      pending.push(() => node.remove());
    };

    Fez.nodeMorph(target, "<li>a</li>", { removeNode: defer });
    // ghost still attached, flagged
    expect(target.children.length).toBe(2);
    expect(liB._fezLeaving).toBe(true);

    // next render: ghost is not matched or re-used, new node inserted normally
    Fez.nodeMorph(target, "<li>a</li><li>c</li>", { removeNode: defer });
    const texts = Array.from(target.children).map((c) => c.textContent);
    expect(texts).toContain("c");
    expect(texts).toContain("b"); // still animating out
    expect(liB._fezLeaving).toBe(true);
    expect(pending.length).toBe(1); // ghost was NOT removed a second time

    pending.forEach((fn) => fn());
    expect(Array.from(target.children).map((c) => c.textContent)).toEqual(["a", "c"]);
    target.remove();
  });

  test("leaving nodes do not break keyed matching or ordering", () => {
    const target = makeTarget(
      "ul",
      '<li key="1">one</li><li key="2">two</li><li key="3">three</li>',
    );
    const two = target.children[1];
    const defer = (parent, node) => {
      node._fezLeaving = true;
    };

    // drop "two" (deferred), reverse the others
    Fez.nodeMorph(target, '<li key="3">three</li><li key="1">one</li>', { removeNode: defer });
    const live = Array.from(target.children).filter((c) => !c._fezLeaving);
    expect(live.map((c) => c.getAttribute("key"))).toEqual(["3", "1"]);
    expect(two._fezLeaving).toBe(true);
    expect(two.isConnected).toBe(true);

    // bring "two" back: ghost is not revived, a fresh node is inserted
    Fez.nodeMorph(
      target,
      '<li key="1">one</li><li key="2">two</li><li key="3">three</li>',
      { removeNode: defer },
    );
    const live2 = Array.from(target.children).filter((c) => !c._fezLeaving);
    expect(live2.map((c) => c.getAttribute("key"))).toEqual(["1", "2", "3"]);
    expect(live2[1]).not.toBe(two);
    target.remove();
  });

  test("default behaviour without removeNode is unchanged", () => {
    const target = makeTarget("ul", "<li>a</li><li>b</li>");
    Fez.nodeMorph(target, "<li>b</li>");
    expect(target.innerHTML).toBe("<li>b</li>");
    target.remove();
  });
});

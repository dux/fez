import { describe, test, expect, beforeAll } from "bun:test";
import { Window } from "happy-dom";
import { nodeMorph, syncClassList, isFormInput } from "../src/fez/lib/morph.js";

let document;

beforeAll(() => {
  const window = new Window();
  document = window.document;
  global.document = document;
});

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function morph(oldHtml, newHtml, opts = {}) {
  const container = document.createElement("div");
  container.innerHTML = oldHtml;
  document.body.appendChild(container);

  const newNode = document.createElement("div");
  newNode.innerHTML = newHtml;

  nodeMorph(container, newNode, opts);

  const result = container.innerHTML;
  container.remove();
  return result;
}

function morphEl(oldHtml, newHtml, opts = {}) {
  const container = document.createElement("div");
  container.innerHTML = oldHtml;
  document.body.appendChild(container);

  const newNode = document.createElement("div");
  newNode.innerHTML = newHtml;

  nodeMorph(container, newNode, opts);
  return container;
}

// ---------------------------------------------------------------------------
// syncClassList
// ---------------------------------------------------------------------------

describe("syncClassList", () => {
  test("adds new class", () => {
    const from = document.createElement("div");
    const to = document.createElement("div");
    from.className = "box active";
    to.className = "box";

    // syncClassList syncs `from` classes onto `to`
    // but actually our API: syncClassList(oldNode, newNode) syncs newNode's classes onto oldNode
    // Let me re-read the function...
    // Actually syncClassList(oldNode, newNode) makes oldNode match newNode
    syncClassList(to, from);

    expect(to.classList.contains("box")).toBe(true);
    expect(to.classList.contains("active")).toBe(true);
  });

  test("removes class", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "box active";
    source.className = "box";

    syncClassList(target, source);

    expect(target.classList.contains("box")).toBe(true);
    expect(target.classList.contains("active")).toBe(false);
  });

  test("handles multiple changes", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "a b c";
    source.className = "b d e";

    syncClassList(target, source);

    expect(target.classList.contains("a")).toBe(false); // removed
    expect(target.classList.contains("b")).toBe(true); // kept
    expect(target.classList.contains("c")).toBe(false); // removed
    expect(target.classList.contains("d")).toBe(true); // added
    expect(target.classList.contains("e")).toBe(true); // added
  });

  test("uses classList.add instead of setAttribute", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "box";
    source.className = "box active";

    let addCalled = false;
    const originalAdd = target.classList.add.bind(target.classList);
    target.classList.add = (...args) => {
      addCalled = true;
      return originalAdd(...args);
    };

    syncClassList(target, source);

    expect(addCalled).toBe(true);
  });

  test("uses classList.remove instead of setAttribute", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "box active";
    source.className = "box";

    let removeCalled = false;
    const originalRemove = target.classList.remove.bind(target.classList);
    target.classList.remove = (...args) => {
      removeCalled = true;
      return originalRemove(...args);
    };

    syncClassList(target, source);

    expect(removeCalled).toBe(true);
  });

  test("handles empty class", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "active";
    source.className = "";

    syncClassList(target, source);

    expect(target.classList.contains("active")).toBe(false);
  });

  test("handles extra whitespace", () => {
    const target = document.createElement("div");
    const source = document.createElement("div");
    target.className = "box";
    source.className = "  box   active  ";

    syncClassList(target, source);

    expect(target.classList.contains("box")).toBe(true);
    expect(target.classList.contains("active")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// isFormInput
// ---------------------------------------------------------------------------

describe("isFormInput", () => {
  test("returns true for INPUT", () => {
    expect(isFormInput(document.createElement("input"))).toBe(true);
  });

  test("returns true for TEXTAREA", () => {
    expect(isFormInput(document.createElement("textarea"))).toBe(true);
  });

  test("returns true for SELECT", () => {
    expect(isFormInput(document.createElement("select"))).toBe(true);
  });

  test("returns false for DIV", () => {
    expect(isFormInput(document.createElement("div"))).toBe(false);
  });

  test("returns false for BUTTON", () => {
    expect(isFormInput(document.createElement("button"))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Basic morphing
// ---------------------------------------------------------------------------

describe("nodeMorph basics", () => {
  test("updates text content", () => {
    expect(morph("<p>old</p>", "<p>new</p>")).toBe("<p>new</p>");
  });

  test("adds new element", () => {
    expect(morph("<p>keep</p>", "<p>keep</p><span>added</span>")).toBe(
      "<p>keep</p><span>added</span>",
    );
  });

  test("removes element", () => {
    expect(morph("<p>keep</p><span>gone</span>", "<p>keep</p>")).toBe(
      "<p>keep</p>",
    );
  });

  test("replaces element with different tag", () => {
    expect(morph("<p>old</p>", "<span>new</span>")).toBe("<span>new</span>");
  });

  test("updates attributes", () => {
    expect(morph('<div class="a"></div>', '<div class="b"></div>')).toBe(
      '<div class="b"></div>',
    );
  });

  test("adds attribute", () => {
    expect(morph("<div></div>", '<div title="hi"></div>')).toBe(
      '<div title="hi"></div>',
    );
  });

  test("removes attribute", () => {
    expect(morph('<div title="hi"></div>', "<div></div>")).toBe("<div></div>");
  });

  test("handles empty old tree", () => {
    expect(morph("", "<p>new</p>")).toBe("<p>new</p>");
  });

  test("handles empty new tree", () => {
    expect(morph("<p>old</p>", "")).toBe("");
  });

  test("handles multiple children", () => {
    const result = morph(
      "<p>1</p><p>2</p><p>3</p>",
      "<p>a</p><p>b</p><p>c</p>",
    );
    expect(result).toBe("<p>a</p><p>b</p><p>c</p>");
  });

  test("preserves element identity when tag matches", () => {
    const container = document.createElement("div");
    container.innerHTML = '<p class="x">old</p>';
    document.body.appendChild(container);

    const p = container.querySelector("p");
    p._marker = "original";

    const newNode = document.createElement("div");
    newNode.innerHTML = '<p class="y">new</p>';

    nodeMorph(container, newNode);

    const current = container.querySelector("p");
    expect(current._marker).toBe("original"); // same element, morphed in place
    expect(current.textContent).toBe("new");
    expect(current.className).toBe("y");

    container.remove();
  });
});

// ---------------------------------------------------------------------------
// Attribute sync
// ---------------------------------------------------------------------------

describe("attribute sync", () => {
  test("preserves root element attributes (root is component wrapper)", () => {
    const container = document.createElement("div");
    container.setAttribute("class", "fez my-comp-fez go123");
    container.setAttribute("data-x", "1");
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    // Template newNode has no class - root classes should be preserved
    newNode.setAttribute("data-y", "2");

    nodeMorph(container, newNode);

    // Root attributes are NOT synced - they belong to Fez, not the template
    expect(container.getAttribute("class")).toBe("fez my-comp-fez go123");
    expect(container.getAttribute("data-x")).toBe("1");

    container.remove();
  });

  test("skips value on focused input", () => {
    const container = document.createElement("div");
    container.innerHTML = '<input value="old" />';
    document.body.appendChild(container);

    const input = container.querySelector("input");
    input.focus(); // make it active element

    const newNode = document.createElement("div");
    newNode.innerHTML = '<input value="new" />';

    nodeMorph(container, newNode);

    // Value should NOT be updated because input is focused
    const current = container.querySelector("input");
    expect(current.getAttribute("value")).toBe("old");

    container.remove();
  });

  test("updates value on non-focused input", () => {
    const container = document.createElement("div");
    container.innerHTML = '<input value="old" />';
    document.body.appendChild(container);

    // Don't focus - leave body as active element

    const newNode = document.createElement("div");
    newNode.innerHTML = '<input value="new" />';

    nodeMorph(container, newNode);

    const current = container.querySelector("input");
    expect(current.getAttribute("value")).toBe("new");
    expect(current.value).toBe("new");

    container.remove();
  });

  test("syncs checkbox checked property on non-focused input", () => {
    const container = document.createElement("div");
    container.innerHTML = '<input type="checkbox" />';
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    newNode.innerHTML = '<input type="checkbox" checked />';

    nodeMorph(container, newNode);

    const current = container.querySelector("input");
    expect(current.hasAttribute("checked")).toBe(true);
    expect(current.checked).toBe(true);

    const unchecked = document.createElement("div");
    unchecked.innerHTML = '<input type="checkbox" />';
    nodeMorph(container, unchecked);

    expect(current.hasAttribute("checked")).toBe(false);
    expect(current.checked).toBe(false);

    container.remove();
  });

  test('syncs checkbox checked property false from checked="false" and checked="undefined"', () => {
    const container = document.createElement("div");
    container.innerHTML = '<input type="checkbox" checked />';
    document.body.appendChild(container);

    const input = container.querySelector("input");
    const falseNode = document.createElement("div");
    falseNode.innerHTML = '<input type="checkbox" checked="false" />';

    nodeMorph(container, falseNode);

    expect(input.hasAttribute("checked")).toBe(false);
    expect(input.checked).toBe(false);

    input.checked = true;
    input.setAttribute("checked", "checked");

    const undefinedNode = document.createElement("div");
    undefinedNode.innerHTML = '<input type="checkbox" checked="undefined" />';

    nodeMorph(container, undefinedNode);

    expect(input.hasAttribute("checked")).toBe(false);
    expect(input.checked).toBe(false);

    container.remove();
  });

  test('syncs boolean property false from disabled="false"', () => {
    const container = document.createElement("div");
    container.innerHTML = '<button disabled="disabled">Next</button>';
    document.body.appendChild(container);

    const button = container.querySelector("button");
    const newNode = document.createElement("div");
    newNode.innerHTML = '<button disabled="false">Next</button>';

    nodeMorph(container, newNode);

    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.disabled).toBe(false);

    container.remove();
  });

  test("syncs selected option property", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<select><option value="a" selected>A</option><option value="b">B</option></select>';
    document.body.appendChild(container);

    const select = container.querySelector("select");
    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<select><option value="a">A</option><option value="b" selected>B</option></select>';

    nodeMorph(container, newNode);

    expect(select.value).toBe("b");
    expect(select.options[0].selected).toBe(false);
    expect(select.options[1].selected).toBe(true);

    container.remove();
  });

  test("class sync uses classList (animation-safe)", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div class="a b"></div>';
    document.body.appendChild(container);

    const el = container.querySelector("div");
    let addCalled = false;
    const origAdd = el.classList.add.bind(el.classList);
    el.classList.add = (...args) => {
      addCalled = true;
      return origAdd(...args);
    };

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="a b c"></div>';

    nodeMorph(container, newNode);

    expect(addCalled).toBe(true);
    expect(el.classList.contains("c")).toBe(true);

    container.remove();
  });

  test("preserves old style when class unchanged and new has no style", () => {
    // same element being re-synced - JS-set style (e.g. tippy positioning)
    // should survive when the template provides neither style nor a class change
    const container = document.createElement("div");
    container.innerHTML = '<div class="card" style="transform: translateX(40px);"></div>';
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="card"></div>';

    nodeMorph(container, newNode);

    expect(container.querySelector("div").getAttribute("style")).toBe(
      "transform: translateX(40px);"
    );

    container.remove();
  });

  test("clears old style when class changes (pjax page swap)", () => {
    // node is being repurposed for a different element - stale style from
    // the previous page (e.g. an <s-grid> div) must not bleed onto the new
    // content (a flex card), or it overrides the new layout
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="xgrid" style="display: grid; gap: 20px; grid-template-columns: repeat(4, 1fr);"></div>';
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="box flex gap-3 p-3"></div>';

    nodeMorph(container, newNode);

    const el = container.querySelector("div");
    expect(el.hasAttribute("style")).toBe(false);
    expect(el.getAttribute("class")).toBe("box flex gap-3 p-3");

    container.remove();
  });

  test("clears old style on classless soft-matched tags (table th)", () => {
    // pjax morph soft-matches bare <th> by tag. A fixed-width column from the
    // previous page must not keep its style on a flex column (no width) in the
    // next page - otherwise Relacija etc. collapse to e.g. 90px after morph.
    const container = document.createElement("div");
    container.innerHTML =
      "<table><thead><tr>" +
      '<th style="width: 90px">Prekovr.</th>' +
      "<th>Zaposlenik</th>" +
      "</tr></thead></table>";
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    newNode.innerHTML =
      "<table><thead><tr>" +
      "<th>Zaposlenik</th>" +
      "<th>Relacija</th>" +
      "</tr></thead></table>";

    nodeMorph(container, newNode);

    const ths = [...container.querySelectorAll("th")];
    expect(ths.map((th) => th.textContent)).toEqual(["Zaposlenik", "Relacija"]);
    expect(ths[0].hasAttribute("style")).toBe(false);
    expect(ths[1].hasAttribute("style")).toBe(false);

    container.remove();
  });

  test("new style attribute always overwrites old", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div class="card" style="color: red;"></div>';
    document.body.appendChild(container);

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="card" style="color: blue;"></div>';

    nodeMorph(container, newNode);

    expect(container.querySelector("div").getAttribute("style")).toBe("color: blue;");

    container.remove();
  });
});

// ---------------------------------------------------------------------------
// fez-keep
// ---------------------------------------------------------------------------

describe("fez-keep", () => {
  test("same fez-keep value preserves element", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div fez-keep="child-1"><span>Original</span></div>';
    document.body.appendChild(container);

    container.querySelector('[fez-keep="child-1"]')._marker = "original";

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div fez-keep="child-1"><span>Updated</span></div>';

    nodeMorph(container, newNode);

    const el = container.querySelector('[fez-keep="child-1"]');
    expect(el._marker).toBe("original");
    expect(el.querySelector("span").textContent).toBe("Original");

    container.remove();
  });

  test("different fez-keep value replaces element", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div fez-keep="child-1"><span>Original</span></div>';
    document.body.appendChild(container);

    container.querySelector('[fez-keep="child-1"]')._marker = "original";

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div fez-keep="child-2"><span>New</span></div>';

    nodeMorph(container, newNode);

    expect(container.querySelector('[fez-keep="child-1"]')).toBeNull();
    expect(
      container.querySelector('[fez-keep="child-2"]')._marker,
    ).toBeUndefined();

    container.remove();
  });

  test("preserves element when siblings change", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="before">Before</div><div fez-keep="kept">Kept</div><div class="after">After</div>';
    document.body.appendChild(container);

    container.querySelector('[fez-keep="kept"]')._marker = "survived";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="new-before">New Before</div><div fez-keep="kept">Kept</div><div class="new-after">New After</div>';

    nodeMorph(container, newNode);

    expect(container.querySelector('[fez-keep="kept"]')._marker).toBe(
      "survived",
    );
    expect(container.querySelector(".before")).toBeNull();
    expect(container.querySelector(".new-before")).not.toBeNull();

    container.remove();
  });

  test("multiple fez-keep elements with reorder", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div fez-keep="a">A</div><div fez-keep="b">B</div><div fez-keep="c">C</div>';
    document.body.appendChild(container);

    container.querySelector('[fez-keep="a"]')._m = "A";
    container.querySelector('[fez-keep="b"]')._m = "B";
    container.querySelector('[fez-keep="c"]')._m = "C";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div fez-keep="c">C</div><div fez-keep="a">A</div><div fez-keep="d">D</div>';

    nodeMorph(container, newNode);

    expect(container.querySelector('[fez-keep="a"]')._m).toBe("A");
    expect(container.querySelector('[fez-keep="c"]')._m).toBe("C");
    expect(container.querySelector('[fez-keep="b"]')).toBeNull();
    expect(container.querySelector('[fez-keep="d"]')._m).toBeUndefined();

    container.remove();
  });

  test("state preserved when fez-keep unchanged", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div fez-keep="child-1" class="child"></div>';
    document.body.appendChild(container);

    container.querySelector(".child")._state = { counter: 42 };

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div fez-keep="child-1" class="child"></div>';

    nodeMorph(container, newNode);

    expect(container.querySelector(".child")._state.counter).toBe(42);

    container.remove();
  });

  test("state lost when fez-keep changes", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div fez-keep="child-1" class="child"></div>';
    document.body.appendChild(container);

    container.querySelector(".child")._state = { counter: 42 };

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div fez-keep="child-2" class="child"></div>';

    nodeMorph(container, newNode);

    expect(container.querySelector('[fez-keep="child-1"]')).toBeNull();
    expect(
      container.querySelector('[fez-keep="child-2"]')._state,
    ).toBeUndefined();

    container.remove();
  });
});

// ---------------------------------------------------------------------------
// ID-based matching (fez-this auto-ID)
// ---------------------------------------------------------------------------

describe("id-based preservation", () => {
  test("node with same ID is preserved across morph", () => {
    const container = document.createElement("div");
    container.id = "fez-c-42";
    container.innerHTML = '<input id="fez-42-name" /><span>v1</span>';
    document.body.appendChild(container);

    const input = container.querySelector("input");
    input._marker = "original";

    const newNode = document.createElement("div");
    newNode.id = "fez-c-42";
    newNode.innerHTML = '<input id="fez-42-name" /><span>v2</span>';

    nodeMorph(container, newNode);

    const current = container.querySelector("#fez-42-name");
    expect(current._marker).toBe("original");
    expect(current === input).toBe(true);

    container.remove();
  });

  test("multiple id-matched inputs preserve references", () => {
    const container = document.createElement("div");
    container.id = "fez-c-42";
    container.innerHTML =
      '<input id="fez-42-first" /><input id="fez-42-last" />';
    document.body.appendChild(container);

    const first = container.querySelector("#fez-42-first");
    const last = container.querySelector("#fez-42-last");
    first._m = "first";
    last._m = "last";

    const newNode = document.createElement("div");
    newNode.id = "fez-c-42";
    newNode.innerHTML = '<input id="fez-42-first" /><input id="fez-42-last" />';

    nodeMorph(container, newNode);

    expect(container.querySelector("#fez-42-first")._m).toBe("first");
    expect(container.querySelector("#fez-42-last")._m).toBe("last");
    expect(container.querySelector("#fez-42-first") === first).toBe(true);
    expect(container.querySelector("#fez-42-last") === last).toBe(true);

    container.remove();
  });
});

// ---------------------------------------------------------------------------
// Fez component preservation (skipNode)
// ---------------------------------------------------------------------------

describe("fez component preservation", () => {
  test("skipNode prevents morphing of child components", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="fez my-comp-fez"><span>Original</span></div>';
    document.body.appendChild(container);

    const comp = container.querySelector(".fez");
    comp.fez = { UID: 1, _destroyed: false };
    comp._marker = "preserved";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="fez my-comp-fez"><span>Changed</span></div>';

    nodeMorph(container, newNode, {
      skipNode: (node) =>
        node.classList?.contains("fez") && node.fez && !node.fez._destroyed,
    });

    const current = container.querySelector(".fez");
    expect(current._marker).toBe("preserved");
    expect(current.querySelector("span").textContent).toBe("Original");

    container.remove();
  });

  test("beforeRemove called on removed fez components", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="fez comp-fez"><span>Comp</span></div><p>Keep</p>';
    document.body.appendChild(container);

    const comp = container.querySelector(".fez");
    comp.fez = { UID: 1, _destroyed: false };

    let removedNode = null;

    const newNode = document.createElement("div");
    newNode.innerHTML = "<p>Keep</p>";

    nodeMorph(container, newNode, {
      skipNode: (node) =>
        node.classList?.contains("fez") && node.fez && !node.fez._destroyed,
      beforeRemove: (node) => {
        if (node.classList?.contains("fez") && node.fez) {
          removedNode = node;
        }
      },
    });

    expect(removedNode).toBe(comp);
    expect(container.querySelector(".fez")).toBeNull();

    container.remove();
  });

  test("onPreserve called for keyed nodes preserved across morph", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div fez-keep="k"><span>orig</span></div>';
    document.body.appendChild(container);

    const kept = container.querySelector("[fez-keep]");

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div fez-keep="k"><span>new</span></div>';

    const preserved = [];
    nodeMorph(container, newNode, {
      onPreserve: (oldNode) => preserved.push(oldNode),
    });

    expect(preserved).toEqual([kept]);
    expect(container.querySelector("[fez-keep] span").textContent).toBe("orig");

    container.remove();
  });

  test("fez component matched by UID when reordered", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<p>text</p><div class="fez a-fez" id="comp-1">A</div><div class="fez b-fez" id="comp-2">B</div>';
    document.body.appendChild(container);

    const compA = container.querySelector("#comp-1");
    const compB = container.querySelector("#comp-2");
    compA.fez = { UID: 1, _destroyed: false, fezName: "a" };
    compB.fez = { UID: 2, _destroyed: false, fezName: "b" };
    compA._m = "A";
    compB._m = "B";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="fez b-fez" id="comp-2">B-new</div><p>text</p><div class="fez a-fez" id="comp-1">A-new</div>';

    nodeMorph(container, newNode, {
      skipNode: (node) =>
        node.classList?.contains("fez") && node.fez && !node.fez._destroyed,
    });

    // Components should be preserved by identity
    expect(container.querySelector("#comp-1")._m).toBe("A");
    expect(container.querySelector("#comp-2")._m).toBe("B");

    container.remove();
  });
});

// ---------------------------------------------------------------------------
// Nested elements
// ---------------------------------------------------------------------------

describe("nested morphing", () => {
  test("updates deeply nested text", () => {
    const result = morph(
      "<div><ul><li>old</li></ul></div>",
      "<div><ul><li>new</li></ul></div>",
    );
    expect(result).toBe("<div><ul><li>new</li></ul></div>");
  });

  test("adds nested element", () => {
    const result = morph(
      "<div><ul><li>1</li></ul></div>",
      "<div><ul><li>1</li><li>2</li></ul></div>",
    );
    expect(result).toBe("<div><ul><li>1</li><li>2</li></ul></div>");
  });

  test("removes nested element", () => {
    const result = morph(
      "<div><ul><li>1</li><li>2</li></ul></div>",
      "<div><ul><li>1</li></ul></div>",
    );
    expect(result).toBe("<div><ul><li>1</li></ul></div>");
  });
});

// ---------------------------------------------------------------------------
// DOM node identity preservation (proves nodes are reused, not recreated)
// ---------------------------------------------------------------------------

describe("keyed siblings that kept their order", () => {
  function morphKeyed(oldHtml, newHtml) {
    const container = document.createElement("div");
    container.innerHTML = oldHtml;
    document.body.appendChild(container);
    const before = [...container.children];
    const newNode = document.createElement("div");
    newNode.innerHTML = newHtml;
    nodeMorph(container, newNode);
    const after = [...container.children];
    const html = container.innerHTML;
    container.remove();
    return { before, after, html };
  }

  test("keep their nodes and take the new attributes, text and children", () => {
    const { before, after, html } = morphKeyed(
      '<p key="a" class="x">one</p>text<p key="b">two<i>i</i></p>',
      '<p key="a" class="y">ONE</p>TEXT<p key="b">two<b>b</b></p>',
    );
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(html).toBe('<p key="a" class="y">ONE</p>TEXT<p key="b">two<b>b</b></p>');
  });

  test("a changed order or key still matches by key", () => {
    const swapped = morphKeyed('<p key="a">a</p><p key="b">b</p>', '<p key="b">b</p><p key="a">a</p>');
    expect(swapped.after[0]).toBe(swapped.before[1]);
    expect(swapped.after[1]).toBe(swapped.before[0]);

    const replaced = morphKeyed('<p key="a">a</p><p key="b">b</p>', '<p key="a">a</p><p key="c">c</p>');
    expect(replaced.after[0]).toBe(replaced.before[0]);
    expect(replaced.after[1]).not.toBe(replaced.before[1]);
    expect(replaced.html).toBe('<p key="a">a</p><p key="c">c</p>');
  });
});

describe("node identity preservation", () => {
  test("preserves child element identity when content is unchanged", () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>hello</p><span>world</span>";
    document.body.appendChild(container);

    // Tag child nodes with random markers to detect recreation
    const marker1 = "rnd-" + Math.random().toString(36).slice(2);
    const marker2 = "rnd-" + Math.random().toString(36).slice(2);
    container.children[0]._marker = marker1;
    container.children[1]._marker = marker2;

    // Morph with identical content
    const newNode = document.createElement("div");
    newNode.innerHTML = "<p>hello</p><span>world</span>";
    nodeMorph(container, newNode);

    // Same DOM nodes should be reused - markers still present
    expect(container.children[0]._marker).toBe(marker1);
    expect(container.children[1]._marker).toBe(marker2);
    expect(container.innerHTML).toBe("<p>hello</p><span>world</span>");

    container.remove();
  });

  test("preserves unchanged siblings when one sibling changes", () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>keep</p><p>old</p><p>keep-too</p>";
    document.body.appendChild(container);

    const marker1 = "rnd-" + Math.random().toString(36).slice(2);
    const marker3 = "rnd-" + Math.random().toString(36).slice(2);
    container.children[0]._marker = marker1;
    container.children[2]._marker = marker3;

    const newNode = document.createElement("div");
    newNode.innerHTML = "<p>keep</p><p>changed</p><p>keep-too</p>";
    nodeMorph(container, newNode);

    // First and third nodes preserved (same tag, soft-matched)
    expect(container.children[0]._marker).toBe(marker1);
    expect(container.children[2]._marker).toBe(marker3);
    // Second node updated in-place
    expect(container.children[1].textContent).toBe("changed");

    container.remove();
  });

  test("preserves deeply nested node identity on unchanged subtree", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="a"><ul><li>one</li><li>two</li></ul></div>';
    document.body.appendChild(container);

    const deepLi = container.querySelector("li");
    const marker = "rnd-" + Math.random().toString(36).slice(2);
    deepLi._marker = marker;

    // Morph with identical structure
    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="a"><ul><li>one</li><li>two</li></ul></div>';
    nodeMorph(container, newNode);

    // Deep node should be the same object
    expect(container.querySelector("li")._marker).toBe(marker);

    container.remove();
  });

  test("recreates node when tag changes (marker lost)", () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>text</p>";
    document.body.appendChild(container);

    const marker = "rnd-" + Math.random().toString(36).slice(2);
    container.children[0]._marker = marker;

    // Change tag from p to span
    const newNode = document.createElement("div");
    newNode.innerHTML = "<span>text</span>";
    nodeMorph(container, newNode);

    // Different tag - node was replaced, marker is gone
    expect(container.children[0]._marker).toBeUndefined();
    expect(container.children[0].tagName).toBe("SPAN");

    container.remove();
  });

  test("preserves keyed elements across reorder", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div fez-keep="a">A</div><div fez-keep="b">B</div><div fez-keep="c">C</div>';
    document.body.appendChild(container);

    const markerA = "rnd-" + Math.random().toString(36).slice(2);
    const markerB = "rnd-" + Math.random().toString(36).slice(2);
    const markerC = "rnd-" + Math.random().toString(36).slice(2);
    container.children[0]._marker = markerA;
    container.children[1]._marker = markerB;
    container.children[2]._marker = markerC;

    // Reorder: C, A, B
    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div fez-keep="c">C</div><div fez-keep="a">A</div><div fez-keep="b">B</div>';
    nodeMorph(container, newNode);

    // All three nodes should be the same objects, just reordered
    expect(container.children[0]._marker).toBe(markerC);
    expect(container.children[1]._marker).toBe(markerA);
    expect(container.children[2]._marker).toBe(markerB);

    container.remove();
  });

  test("leading sibling removal does not mismatch by tag", () => {
    // Simulates {#if} removing leading children - the classic bug
    // Old: [div.overlay] [div.picker] [div.button] [input]
    // New: [div.button] [input]
    // The differ should match div.button<->div.button, not div.overlay<->div.button
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="overlay">Overlay</div><div class="picker">Picker</div><div class="button">Button</div><input type="hidden" />';
    document.body.appendChild(container);

    const buttonEl = container.querySelector(".button");
    buttonEl._marker = "original-button";
    const inputEl = container.querySelector("input");
    inputEl._marker = "original-input";

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="button">Button</div><input type="hidden" />';

    nodeMorph(container, newNode);

    // The button should be matched to the OLD button element (same class)
    const currentButton = container.querySelector(".button");
    expect(currentButton._marker).toBe("original-button");
    expect(currentButton.textContent).toBe("Button");

    // The input should be preserved
    const currentInput = container.querySelector("input");
    expect(currentInput._marker).toBe("original-input");

    // Overlay and picker should be gone
    expect(container.querySelector(".overlay")).toBeNull();
    expect(container.querySelector(".picker")).toBeNull();

    expect(container.innerHTML).toBe(
      '<div class="button">Button</div><input type="hidden">',
    );

    container.remove();
  });

  test("leading sibling addition does not mismatch", () => {
    // Simulates {#if} adding leading children
    // Old: [div.button] [input]
    // New: [div.overlay] [div.picker] [div.button] [input]
    const container = document.createElement("div");
    container.innerHTML = '<div class="button">Button</div><input type="hidden" />';
    document.body.appendChild(container);

    const buttonEl = container.querySelector(".button");
    buttonEl._marker = "original-button";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="overlay">Overlay</div><div class="picker">Picker</div><div class="button">Button</div><input type="hidden" />';

    nodeMorph(container, newNode);

    // The button should be matched to the old button (same class), not to the overlay
    const currentButton = container.querySelector(".button");
    expect(currentButton._marker).toBe("original-button");

    // Overlay and picker are new elements
    expect(container.querySelector(".overlay")).not.toBeNull();
    expect(container.querySelector(".picker")).not.toBeNull();

    container.remove();
  });

  test("preserves JS-set inline styles when template has no style attr", () => {
    // Simulates positionPicker() setting inline styles on an element
    // whose template has no style attribute
    const container = document.createElement("div");
    container.innerHTML = '<div class="picker">Content</div>';
    document.body.appendChild(container);

    const picker = container.querySelector(".picker");
    picker.style.left = "100px";
    picker.style.top = "200px";
    picker.style.visibility = "visible";

    // Re-render with same structure, no style in template
    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="picker">Updated</div>';

    nodeMorph(container, newNode);

    const current = container.querySelector(".picker");
    expect(current.style.left).toBe("100px");
    expect(current.style.top).toBe("200px");
    expect(current.style.visibility).toBe("visible");
    expect(current.textContent).toBe("Updated");

    container.remove();
  });

  test("syncs style when template explicitly sets it", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div class="box" style="color: red;">Text</div>';
    document.body.appendChild(container);

    const el = container.querySelector(".box");
    el.style.left = "50px"; // JS-set

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div class="box" style="color: blue;">Text</div>';

    nodeMorph(container, newNode);

    const current = container.querySelector(".box");
    expect(current.getAttribute("style")).toBe("color: blue;");

    container.remove();
  });

  test("preserves inline styles on matched elements when leading siblings removed", () => {
    // The original color-hue bug: picker had inline position styles set by JS
    // When {#if} removed overlay before picker, differ mismatched and lost styles
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="preview" style="background: red;">Preview</div><input /><div class="overlay"></div><div class="picker" style="left: 100px; top: 200px;">Picker Content</div>';
    document.body.appendChild(container);

    const pickerEl = container.querySelector(".picker");
    pickerEl._marker = "original-picker";

    // Close: remove overlay and picker
    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div class="preview" style="background: blue;">Preview</div><input />';

    nodeMorph(container, newNode);

    // Preview should be updated, not replaced with picker content
    const preview = container.querySelector(".preview");
    expect(preview.textContent).toBe("Preview");
    expect(preview.getAttribute("style")).toBe("background: blue;");

    // Picker and overlay should be gone
    expect(container.querySelector(".picker")).toBeNull();
    expect(container.querySelector(".overlay")).toBeNull();

    container.remove();
  });

  test("key attribute enables exact matching across leading removal", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div key="0" class="overlay">Overlay</div><div key="1" class="picker">Picker</div><div key="2" class="button">Button</div>';
    document.body.appendChild(container);

    const buttonEl = container.querySelector(".button");
    buttonEl._marker = "original-button";

    const newNode = document.createElement("div");
    newNode.innerHTML = '<div key="2" class="button">Button</div>';

    nodeMorph(container, newNode);

    const current = container.querySelector(".button");
    expect(current._marker).toBe("original-button");
    expect(container.querySelector(".overlay")).toBeNull();
    expect(container.querySelector(".picker")).toBeNull();

    container.remove();
  });

  test("key attribute enables exact matching across leading addition", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div key="2" class="button">Button</div><input key="3" />';
    document.body.appendChild(container);

    const buttonEl = container.querySelector(".button");
    buttonEl._marker = "original-button";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<div key="0" class="overlay">Overlay</div><div key="1" class="picker">Picker</div><div key="2" class="button">Button</div><input key="3" />';

    nodeMorph(container, newNode);

    const current = container.querySelector(".button");
    expect(current._marker).toBe("original-button");
    expect(container.querySelector(".overlay")).not.toBeNull();
    expect(container.querySelector(".picker")).not.toBeNull();

    container.remove();
  });

  test("fez component nodes are preserved and never morphed", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<p>before</p><div class="fez my-comp-fez">internal content</div><p>after</p>';
    document.body.appendChild(container);

    // Simulate a fez component instance on the node
    const compNode = container.children[1];
    compNode.fez = { UID: 42, fezName: "my-comp", _destroyed: false };

    const marker = "rnd-" + Math.random().toString(36).slice(2);
    compNode._marker = marker;
    // Add internal state that should survive
    compNode.innerHTML = "modified by component";

    const newNode = document.createElement("div");
    newNode.innerHTML =
      '<p>before</p><div class="fez my-comp-fez">template placeholder</div><p>after</p>';
    nodeMorph(container, newNode, {
      skipNode: (node) =>
        node.classList?.contains("fez") && node.fez && !node.fez._destroyed,
    });

    // Component node preserved, internal content unchanged
    expect(container.children[1]._marker).toBe(marker);
    expect(container.children[1].innerHTML).toBe("modified by component");
    // Surrounding nodes updated normally
    expect(container.children[0].textContent).toBe("before");
    expect(container.children[2].textContent).toBe("after");

    container.remove();
  });

  test("a removed value attribute clears the live input value", () => {
    const container = morphEl('<input value="stale">', "<input>");
    const input = container.querySelector("input");
    expect(input.value).toBe("");
    container.remove();
  });
});

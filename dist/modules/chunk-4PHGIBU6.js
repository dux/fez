// v: 4.3.5 | AGENTS: https://raw.githubusercontent.com/dux/fez/refs/heads/main/AGENTS.md
import {
  evaluate,
  loadText
} from "./chunk-GJKNTAIC.js";

// src/fez/defaults.js
var loadDefaults = () => {
  Fez(
    "fez-component",
    class {
      init() {
        this.state.fallback = this.root.innerHTML;
      }
      // Mount and every parent re-render: a new name swaps the child, the same
      // name keeps it and hands it the new props (re-render on change + onRefresh).
      onRefresh(props, changed) {
        if ("name" in changed) {
          this.show(props);
          return;
        }
        const node = this.root.firstElementChild;
        const child = node?.fez;
        if (child && !child._destroyed) {
          child.fezApplyProps(child.class.castProps(this.childProps(), props.name));
        } else if (node?.tagName.toLowerCase() === props.name) {
          node.props = this.childProps();
        }
      }
      show(props) {
        if (Fez.index[props.name]?.class) {
          const tag = document.createElement(props.name);
          tag.props = this.childProps();
          this.root.replaceChildren(tag);
        } else {
          this.root.innerHTML = this.state.fallback;
        }
      }
      // raw values, never this component's props proxy: a child write through
      // it would re-render this wrapper. `name` is ours, not the child's.
      childProps() {
        const { name, ...rest } = this._propsRaw;
        return rest.props || rest["data-props"] || rest;
      }
    }
  );
  Fez(
    "fez-include",
    class {
      init(props) {
        loadText(props.src).then((data) => {
          if (!this.root) {
            return;
          }
          const dom = Fez._.domRoot(data);
          Fez.head(dom);
          this.root.innerHTML = dom.innerHTML;
        }).catch((error) => Fez.onError("fetch", error));
      }
    }
  );
  Fez(
    "fez-if",
    class {
      init(props) {
        const test = evaluate("<fez-if>", `return (${props.if || props.test})`);
        if (!test()) {
          this.root.remove();
        }
      }
    }
  );
};
if (typeof Fez !== "undefined" && Fez && typeof document !== "undefined" && document.head) {
  loadDefaults();
}
export {
  loadDefaults
};
//# sourceMappingURL=chunk-4PHGIBU6.js.map

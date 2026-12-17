import evaluate from './lib/evaluate.js';
import { loadText } from './lib/request.js';

// Wrap defaults in a function to avoid immediate execution
const loadDefaults = () => {
  // include fez component by name; children are the fallback for an unknown name
  //<fez-component name="some-node" :props="fez.props"><p>Not found</p></fez-component>
  Fez(
    'fez-component',
    class {
      init() {
        this.state.fallback = this.root.innerHTML;
      }

      // Mount and every parent re-render: a new name swaps the child, the same
      // name keeps it and hands it the new props (re-render on change + onRefresh).
      onRefresh(props, changed) {
        if ('name' in changed) {
          this.show(props);
          return;
        }
        const node = this.root.firstElementChild;
        const child = node?.fez;
        if (child && !child._destroyed) {
          child.fezApplyProps(child.class.castProps(this.childProps(), props.name));
        } else if (node?.tagName.toLowerCase() === props.name) {
          // not connected yet - it reads node.props when it does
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
        return rest.props || rest['data-props'] || rest;
      }
    },
  );

  // include remote data from url
  // <fez-include src="/parts/header.html"></fez-include>
  Fez(
    'fez-include',
    class {
      init(props) {
        loadText(props.src)
          .then((data) => {
            // the response can land after the include was removed
            if (!this.root) {
              return;
            }
            const dom = Fez._.domRoot(data);
            Fez.head(dom); // include scripts and load fez components
            this.root.innerHTML = dom.innerHTML;
          })
          .catch((error) => Fez.onError('fetch', error));
      }
    },
  );

  // Show node only if test validates
  // <fez-if if="window.foo">...
  Fez(
    'fez-if',
    class {
      init(props) {
        const test = evaluate('<fez-if>', `return (${props.if || props.test})`);
        if (!test()) {
          this.root.remove();
        }
      }
    },
  );
};

// Only load defaults if Fez is available and DOM exists
if (typeof Fez !== 'undefined' && Fez && typeof document !== 'undefined' && document.head) {
  loadDefaults();
}

// Export for use in tests
export { loadDefaults };

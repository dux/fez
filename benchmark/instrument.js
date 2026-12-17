// Benchmark-only source transforms of the fez runtime (doc/feature/part-renderer.md, Phase 0).
// Each feature is a list of exact text edits; an anchor that is missing or found
// a different number of times fails the build, so a refactor breaks the harness
// loudly instead of measuring nothing.
//
// Features:
//   cpu       - every build: fezRender reports to __fezBench.begin/end (render CPU per action),
//               fezOnDestroy to __fezBench.destroyed
//   profiled  - phase split of a render (enter/leave around each step), child mount,
//               prop refresh, live slot, teardown
//   mount     - with profiled: the steps of mounting one component (connectNode)
//
// The Phase 0 cheap fixes (a1 directive flags, a3 string hash-skip, a5 ordered
// keyed fast path) shipped in the runtime; a2 was dropped.

const B = 'globalThis.__fezBench';
const wrap = (stmt, phase, indent = '        ') =>
  `${B}.enter('${phase}');\n${indent}${stmt}\n${indent}${B}.leave();`;
// one statement, same indent
const step = (indent, stmt, phase) => ({ find: `${indent}${stmt}\n`, replace: `${indent}${wrap(stmt, phase, indent)}\n` });

const EDITS = {
  cpu: {
    'src/fez/instance.js': [
      {
        find: '  fezRender(template) {\n',
        replace: `  fezRender(template) {\n    const __t = ${B}.begin(this);\n    try {\n      return this.__benchRender(template);\n    } finally {\n      ${B}.end(__t);\n    }\n  }\n\n  __benchRender(template) {\n`,
      },
      {
        find: '  fezOnDestroy() {\n',
        replace: `  fezOnDestroy() {\n    const __t = performance.now();\n    try {\n      return this.__benchDestroy();\n    } finally {\n      ${B}.destroyed(performance.now() - __t);\n    }\n  }\n\n  __benchDestroy() {\n`,
      },
    ],
  },

  profiled: {
    'src/fez/instance.js': [
      step('    ', 'this.beforeRender();', 'before'),
      step('    ', 'this.fezCheckTasks();', 'tasks'),
      step('      ', 'renderedTpl = template(this);', 'template'),
      step('        ', 'html = this.fezParseHtml(renderedTpl);', 'handlers'),
      step('        ', 'newNode.innerHTML = html;', 'parse'),
      step('        ', 'this.fezPromoteInternalKeys(newNode);', 'keys'),
      step('    ', 'this.fezKeepNode(newNode);', 'keep'),
      step('    ', 'const inputValues = this.fezSaveInputValues();', 'inputs'),
      step('    ', 'const flip = measureFlip(this._fezFlipNodes);', 'flip'),
      step('      ', 'Fez.nodeMorph(this.root, newNode);', 'morph'),
      step('    ', 'this.fezRestoreInputValues(inputValues);', 'inputs'),
      step('    ', 'this.fezRenderPostProcess();', 'post'),
      step('    ', 'playFlip(flip);', 'flip'),
      step('          ', 'this.afterRender();', 'after'),
      { find: '    this.fezGlobals.commitRender();\n    this.afterRender();\n  }\n', replace: `    this.fezGlobals.commitRender();\n    ${wrap('this.afterRender();', 'after', '    ')}\n  }\n` },
    ],
    'src/fez/connect.js': [step('            ', 'connectNode(name, this);', 'mount')],
    'src/fez/lib/fez-morph.js': [
      step('    ', 'nextProps = fez.class.getProps(newNode, oldNode);', 'child-props'),
      step('  ', 'fez.fezApplyProps(nextProps);', 'child-refresh'),
      step('        ', 'node.fez.fezOnDestroy?.();', 'teardown'),
      step('          ', 'morphLiveSlot(oldNode, newNode);', 'slot'),
      {
        find: '    shouldPreserve: shouldPreserveFezComponent,\n',
        replace: `    shouldPreserve: (a, b) => {\n      ${B}.enter('preserve-check');\n      try {\n        return shouldPreserveFezComponent(a, b);\n      } finally {\n        ${B}.leave();\n      }\n    },\n`,
      },
    ],
  },

  mount: {
    'src/fez/connect.js': [
      step('      ', 'const own = Reflect.construct(userKlass, [], new.target);', 'mount:user-class'),
      step('  ', 'const newNode = klass.createRootNode(node);', 'mount:root'),
      step('  ', 'const fez = new klass();', 'mount:construct'),
      step('  ', 'fez.props = klass.getProps(node, newNode);', 'mount:props'),
      step('  ', 'newNode._fezSignature = node.outerHTML;', 'mount:signature'),
      step('  ', 'fez.fezSlot(node, newNode);', 'mount:slot'),
      step('  ', 'fez.fezRegister();', 'mount:register'),
      step('    ', 'fez.fezInit();', 'mount:init'),
      step('    ', 'const cleanup = fez.onMount(fez.props);', 'mount:onMount'),
      step('    ', 'fez.onRefresh(fez.props, { ...fez._propsRaw });', 'mount:onRefresh'),
    ],
    'src/fez/instance.js': [
      step('    ', 'this.state = this.fezReactiveStore(this._stateRaw);', 'mount:state'),
      step('    ', 'this.globalState = Fez.state.createProxy(this);', 'mount:global-state'),
      step('    ', 'this.fezRegisterBindMethods();', 'mount:bind-methods'),
    ],
  },
};

export const FEATURES = Object.keys(EDITS);

/**
 * Apply the edits of `features` to the source of `file` (repo-relative path).
 */
export function transform(file, source, features) {
  let out = source;
  for (const feature of features) {
    for (const edit of EDITS[feature]?.[file] || []) {
      const count = out.split(edit.find).length - 1;
      if (count !== 1) {
        throw new Error(`${feature}: anchor found ${count}x (want 1) in ${file}:\n${edit.find}`);
      }
      out = out.replace(edit.find, () => edit.replace);
    }
  }
  return out;
}

/** The files any feature edits */
export const FILES = [...new Set(Object.values(EDITS).flatMap((edits) => Object.keys(edits)))];

/**
 * Render function around compiled template code: a throw is reported (or
 * rethrown with opts.strict) and the render keeps the last good DOM.
 * Runtime code shared by precompiled (bundler) and runtime-compiled templates.
 *
 * @param {Function} render - (ctx) => HTML string
 * @param {Object} opts - { name, strict }
 * @param {string} [source] - template code, logged on a runtime error
 */
export function wrapRender(render, opts = {}, source = '') {
  const componentName = opts.name || 'unknown';
  return (ctx) => {
    try {
      return render(ctx);
    } catch (e) {
      if (opts.strict) {
        throw new Error(
          `FEZ template runtime error in <${ctx.fezName || componentName}>: ${e.message}`,
          { cause: e },
        );
      }
      console.error(`FEZ template runtime error in <${ctx.fezName || componentName}>:`, e.message);
      if (source) {
        console.error('Template source:', source.substring(0, 500));
      }
      // picked up by fezRender for an onError boundary
      ctx._fezTemplateError = e;
      // null, not '': the render keeps the last good DOM instead of morphing to empty
      return null;
    }
  };
}

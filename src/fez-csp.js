/**
 * Fez CSP build (`@dinoreic/fez/csp`): every addon but the runtime compiler,
 * which cannot run without 'unsafe-eval'. Components come precompiled from
 * the bundler plugin; build.js swaps lib/evaluate.js for evaluate-csp.js.
 */

import Fez, { FezBase } from './fez-core.js';
import './fez/addons/pjax.js';
import './fez/addons/dollar.js';
import './fez/addons/dev.js';

export default Fez;
export { Fez, FezBase };

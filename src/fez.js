/**
 * Fez - Runtime Custom DOM Elements Library, full build: the core runtime
 * (src/fez-core.js) with every addon.
 */

import Fez, { FezBase } from './fez-core.js';
import './fez/addons/compiler.js';
import './fez/addons/pjax.js';
import './fez/addons/dollar.js';
import './fez/addons/dev.js';

export default Fez;
export { Fez, FezBase };

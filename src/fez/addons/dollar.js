// Fez.$ addon (`@dinoreic/fez/dollar`, part of the full build): the small
// jQuery-shaped DOM layer and this.$root.

import Fez, { FezBase } from '../../fez-core.js';
import attachDollar from '../lib/dollar.js';

attachDollar(Fez);

Object.defineProperty(FezBase.prototype, '$root', {
  configurable: true,
  get() {
    return Fez.$(this.root);
  },
});

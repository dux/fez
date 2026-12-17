// Pjax addon (`@dinoreic/fez/pjax`, part of the full build): Fez.url, and
// Fez.pjax / Fez.load / Fez.refresh / Fez.runScripts with the navigation
// handlers (see pjax/boot.js).

import Fez from '../../fez-core.js';
import attachUrl from '../lib/url.js';
import bootPjax from '../pjax/boot.js';

attachUrl(Fez);

if (Fez._.primary) {
  bootPjax();
}

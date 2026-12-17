// Dev tools addon (`@dinoreic/fez/dev`, part of the full build): Fez.dev.dump,
// Fez.dev.highlightAll (Ctrl/Cmd + E) and window.LOG.

import Fez from '../../fez-core.js';
import objectDump from '../utils/dump.js';
import highlightAll from '../utils/highlight_all.js';

Fez.dev = { dump: objectDump, highlightAll };

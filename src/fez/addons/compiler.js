// Runtime compiler addon (`@dinoreic/fez/compiler`, part of the full build):
// Fez.compile for <script fez>, <xmp fez>, <template fez> and .fez files loaded
// at runtime, string HTML templates, and the built-ins that compile in the
// browser (fez-inline, fez-demo, fez-demo-nav). Import it before the
// components that need it.

import Fez from '../../fez-core.js';
import compile from '../compile.js';
import createTemplate, { htmlTemplate } from '../lib/template.js';
import { stripGeneratedNotice } from '../lib/source-parser.js';
import loadCompilerDefaults from '../defaults-compiler.js';

Fez.compile = compile;
Fez._.createTemplate = createTemplate;
Fez._.htmlTemplate = htmlTemplate;
Fez._.stripGeneratedNotice = stripGeneratedNotice;

if (Fez._.primary) {
  loadCompilerDefaults(Fez);
}

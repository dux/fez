import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildStaticSite } from '../src/static.js';
import { parseFezSource, stripFezDefinitions } from '../src/fez/lib/source-parser.js';

function writeIfChanged(file, content) {
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== content) {
    fs.writeFileSync(file, content);
  }
}

export function writeDocsIndex(root = process.cwd()) {
  const directory = path.join(root, 'pages_src/root/fez');
  const names = fs
    .readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && entry.name.endsWith('.fez') && !entry.name.includes('.tmp.'),
    )
    .map((entry) => 'fez/' + entry.name.slice(0, -4))
    .sort();
  const siteRoot = path.dirname(directory);
  writeIfChanged(path.join(siteRoot, 'fez.txt'), names.join('\n') + '\n');

  // The picker needs the entire catalog before any component requests finish.
  const demos = [];
  const helpers = [];
  for (const name of names) {
    const source = fs.readFileSync(path.join(siteRoot, name + '.fez'), 'utf8');
    const { demo } = parseFezSource(stripFezDefinitions(source));
    (demo.trim() ? demos : helpers).push(path.basename(name));
  }
  const sizes = {};
  const dist = path.join(root, 'dist');
  if (fs.existsSync(dist)) {
    for (const entry of fs.readdirSync(dist, { withFileTypes: true })) {
      if (
        !entry.isFile() ||
        entry.name.includes('.tmp.') ||
        !/^fez(\.\w+)*\.c?js$/.test(entry.name)
      ) {
        continue;
      }
      const bytes = fs.readFileSync(path.join(dist, entry.name));
      sizes[entry.name] = { bytes: bytes.length, gzip: Bun.gzipSync(bytes).length };
    }
  }
  writeIfChanged(
    path.join(siteRoot, 'fez-site.json'),
    JSON.stringify({ demos, helpers, sizes }) + '\n',
  );
  return names.length;
}

export function buildLibrary(root = process.cwd()) {
  execFileSync(process.execPath, ['run', 'build'], { cwd: root, stdio: 'inherit' });
}

export async function buildDocsSite(root = process.cwd()) {
  writeDocsIndex(root);
  const result = await buildStaticSite({ root });
  process.stdout.write(
    `Built ${result.pages} pages and ${result.assets} assets -> ${result.outputDir}\n`,
  );
  return result;
}

if (import.meta.main) {
  await buildDocsSite();
}

/** From the repository root, run node scripts/build.cjs. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = require('./project-root.cjs');
const site = path.join(root, 'site');
const run = (bin, ...args) => execFileSync(bin, args, { cwd: root, stdio: 'inherit', windowsHide: true });
const python = process.platform === 'win32' ? 'python' : 'python3';

run(process.execPath, 'scripts/adapt-data.cjs');
run(python, '-X', 'utf8', 'scripts/make-i18n-data.py');
run(process.execPath, 'scripts/adapt-i18n.cjs');
if (process.argv.includes('--media')) {
  run(process.execPath, 'scripts/build-desk.cjs');
  run(process.execPath, 'scripts/build-thumbnails.cjs');
}
run(process.execPath, 'scripts/adapt-entry-shell.cjs');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
if (/noindex|nofollow/i.test(html)) throw Error('Homepage blocks indexing');
for (const [script, source] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
  if (script.startsWith('<script type="application/ld+json"')) JSON.parse(source);
  else if (source.trim()) new vm.Script(source, { filename: script.slice(0, script.indexOf('>') + 1) });
}
for (const name of fs.readdirSync(site)) {
  if (name.endsWith('.js')) new vm.Script(fs.readFileSync(path.join(site, name), 'utf8'), { filename: name });
}
const catalogue = require('../site/portfolio-data.json');
const { sourceWidths } = require('./desk-media.cjs');
const media = Object.entries(sourceWidths).flatMap(([name, sizes]) =>
  sizes.map((w) => 'studio/' + name + '-' + w + '.webp')
);
for (const { key, images } of catalogue.projects) {
  media.push('previews/' + key + '.webp', ...images.map((_, i) => 'previews/' + key + '-' + i + '.webp'));
}
for (let i = 1; i <= 6; i++) {
  media.push(`previews/photo-${i}.webp`, `previews/photo-${i}-352.webp`);
}
for (const asset of media) {
  if (!fs.existsSync(path.join(site, 'assets', asset)))
    throw Error('Run node scripts/build.cjs --media for ' + asset);
}
console.log('Checked desktop, mobile, catalogue and entry script outputs.');

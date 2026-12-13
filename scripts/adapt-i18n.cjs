/** Compile the locale dictionary into the small, deferred client module. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const site = path.resolve(__dirname, '../site');
const dictionaries = JSON.parse(fs.readFileSync(path.join(site, 'locales.json'), 'utf8'));
// The archive includes earlier help and channel text. Only ship active labels.
for (const strings of Object.values(dictionaries)) {
  for (const key of Object.keys(strings)) {
    if (!/^(?:site|ui|process|type|project)\./.test(key) && key !== 'native.newTab') delete strings[key];
  }
}
const template = fs.readFileSync(path.join(__dirname, 'i18n-runtime.js'), 'utf8');
const marker = /\/\* DICTIONARIES \*\/\s*\{\}/;
if (!marker.test(template)) throw Error('Missing dictionary marker in i18n-runtime.js');
const runtime = template.replace(marker, () =>
  JSON.stringify(dictionaries, null, 2).replaceAll('\n', '\n  ')
);
new vm.Script(runtime);
fs.writeFileSync(path.join(site, 'portfolio-i18n.js'), runtime);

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
    if (!/^(?:site|ui|type|project)\./.test(key) && key !== 'native.newTab') delete strings[key];
  }
}
const { createPageModel } = require('./page-model.cjs');
const book = require('../authoring/pages.json');
const template = fs.readFileSync(path.join(__dirname, 'i18n-runtime.js'), 'utf8');
function insert(source, marker, value) {
  if (!source.includes(marker)) throw Error('Missing marker in i18n-runtime.js: ' + marker);
  return source.replace(marker, () => value);
}
const data = (value) => JSON.stringify(value, null, 2).replaceAll('\n', '\n  ');
let runtime = insert(template, '/* DICTIONARIES */ {}', data(dictionaries));
runtime = insert(runtime, '/* PAGE_COPY */ {}', data(book));
runtime = insert(runtime, '/* MODEL */ null', createPageModel.toString());
new vm.Script(runtime);
fs.writeFileSync(path.join(site, 'portfolio-i18n.js'), runtime);

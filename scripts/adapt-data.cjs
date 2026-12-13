/** Compile the public catalogue from the authored materials. Originals stay intact. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = require('./project-root.cjs');
const site = path.join(root, 'site');
const input = JSON.parse(fs.readFileSync(path.join(root, 'authoring/projects.json'), 'utf8'));
const dimensions = require('./project-media-frames.json');
const used = new Set(),
  keys = new Set(['home', 'work', 'despre', 'process', 'about', 'contact']);
const videoPosters = [];

function asset(filename, extension) {
  if (
    typeof filename !== 'string' ||
    !/^assets\/[a-zA-Z0-9._/-]+$/.test(filename) ||
    filename.includes('..') ||
    !filename.endsWith(extension) ||
    !fs.statSync(path.join(site, filename), { throwIfNoEntry: false })?.isFile()
  )
    throw Error('Missing or invalid asset: ' + filename);
  return '/' + filename;
}

if (!Array.isArray(input) || !input.length) throw Error('Empty catalogue');
const projects = input.map(({ id: key, title: name, materials, status: type, url: externalUrl }) => {
  if (!/^[a-z0-9-]+$/.test(key) || keys.has(key) || !name?.trim()) throw Error('Invalid project: ' + key);
  keys.add(key);
  const target = new URL(externalUrl);
  if (target.protocol !== 'https:' || target.username || target.password)
    throw Error('Expected a public HTTPS URL for ' + key);
  if (!materials?.length || materials[0].type !== 'image')
    throw Error('The first material must be a cover image: ' + key);
  const ids = new Set();
  const images = materials.map(({ id, src, poster, type }) => {
    if (!id || ids.has(id) || !['video', 'image'].includes(type))
      throw Error('Invalid material: ' + key + '/' + id);
    ids.add(id);
    const url = asset(src, type === 'video' ? '.mp4' : '.webp');
    if (type === 'video') videoPosters.push({ video: url, poster: asset(poster, '.webp') });
    const frame = dimensions[url];
    if (frame?.length !== 2 || !frame.every((v) => Number.isSafeInteger(v) && v > 0))
      throw Error('Missing frame dimensions: ' + url);
    used.add(url);
    return url;
  });
  return { key, name, type, externalUrl, images, portfolioCase: true };
});
for (const filename of Object.keys(dimensions))
  if (!used.has(filename)) throw Error('Unused frame: ' + filename);
fs.writeFileSync(
  path.join(site, 'portfolio-data.json'),
  JSON.stringify({ projects, dimensions, videoPosters }, null, 2) + '\n'
);
console.log(
  'Validated ' +
    projects.length +
    ' projects, ' +
    used.size +
    ' materials and ' +
    videoPosters.length +
    ' posters.'
);

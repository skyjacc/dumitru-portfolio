/** Web-sized exports from the original artwork, preserving alpha and crop coordinates. */
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const site = path.resolve(__dirname, '../site');
const output = path.join(site, 'assets', 'studio');
fs.mkdirSync(output, { recursive: true });
let bytes = 0;
function exportWebp(filename, source, width, quality) {
  const input = path.join(site, source),
    dest = path.join(output, filename + '.webp');
  if (!fs.existsSync(dest) || fs.statSync(dest).mtimeMs < fs.statSync(input).mtimeMs)
    execFileSync(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-y',
        '-threads',
        '2',
        '-i',
        input,
        '-vf',
        'scale=' + width + ':-2:flags=lanczos,format=bgra',
        '-frames:v',
        '1',
        '-c:v',
        'libwebp',
        '-compression_level',
        '5',
        '-quality',
        String(quality),
        dest,
      ],
      { windowsHide: true }
    );
  bytes += fs.statSync(dest).size;
}
const { sourceWidths } = require('./desk-media.cjs');
for (const [name, sizes] of Object.entries(sourceWidths)) {
  const v = { notebook: 'v3', scissors: 'v3', phone: 'v4' }[name] || 'v2';
  for (const size of sizes)
    exportWebp(
      name + '-' + size,
      'hero/desk/' + v + '/' + name + '.webp',
      size,
      name === 'laptop' || name === 'phone' ? 89 : 85
    );
}
for (const name of [
  'arrowhead.png',
  'hammer.png',
  'eyes-inner.webp',
  'eyes-outer.webp',
  'process.webp',
  'heart.webp',
  'click-burst.png',
]) {
  exportWebp(
    path.parse(name).name,
    'assets/nav-reference/' + name,
    name === 'click-burst.png' ? 160 : 96,
    92
  );
}
for (const name of ['winter', 'latewinter', 'spring', 'summer', 'autumn', 'lateautumn', 'earlywinter']) {
  exportWebp(name, 'hero/loader/' + name + '.webp', 336, 86);
}
console.log('Web copies: ' + Math.round(bytes / 1024) + ' KiB across all breakpoints and seasons.');

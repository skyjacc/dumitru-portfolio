/** Resize copies for Web delivery. Original materials remain the detail view. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const site = path.resolve(__dirname, '../site');
const data = JSON.parse(fs.readFileSync(path.join(site, 'portfolio-data.json'), 'utf8'));
const dest = path.join(site, 'assets', 'previews');
fs.mkdirSync(dest, { recursive: true });

function write(src, filename, width, quality) {
  const target = path.join(dest, filename + '.webp');
  const input = path.join(site, src);
  if (fs.existsSync(target) && fs.statSync(target).mtimeMs >= fs.statSync(input).mtimeMs) return;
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
      'scale=' + width + ':-2:flags=lanczos',
      '-frames:v',
      '1',
      '-c:v',
      'libwebp',
      '-compression_level',
      '5',
      '-quality',
      String(quality),
      target,
    ],
    { windowsHide: true }
  );
}

const profileOnly = process.argv.includes('--profile-only');
for (const project of profileOnly ? [] : data.projects.filter((p) => p.portfolioCase)) {
  write(project.images[0], project.key, 640, 80);
  project.images.forEach((src, i) => {
    const poster = data.videoPosters.find((item) => item.video === src)?.poster;
    const source = poster || src;
    write(source, project.key + '-' + i, src.endsWith('/mobile.webp') ? 80 : 144, 68);
  });
}
for (let i = 1; i <= 6; i++) {
  const source = '/assets/about/instagram/photo-' + i + '.jpg';
  write(source, 'photo-' + i, 256, 80);
  write(source, 'photo-' + i + '-352', 352, 80);
}
console.log(
  profileOnly ? 'Prepared profile previews.' : 'Prepared Work covers, thumbnails and profile photos.'
);

/** Compose the two static Vercel entry points from the same catalogue and assets. */
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '../site');
const read = (file) => fs.readFileSync(path.join(site, file), 'utf8');
const { en, ro, ru } = JSON.parse(read('locales.json'));
const catalogue = JSON.parse(read('portfolio-data.json'));
const projects = catalogue.projects.filter((project) => project.portfolioCase);
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );
const inScript = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const keys = new Set();
const entries = projects.map(({ key, name, images, externalUrl }) => {
  if (!/^[a-z0-9-]+$/.test(key) || keys.has(key) || new URL(externalUrl).protocol !== 'https:')
    throw Error('Check project key and URL: ' + key);
  keys.add(key);
  for (const locale of [en, ro, ru])
    if (locale['project.' + key]?.materialLabels?.length !== images.length)
      throw Error('Missing translation: ' + key);
  const sizes = images.map((src) => {
    if (!src.startsWith('/assets/') || src.includes('..') || !fs.existsSync(path.join(site, src)))
      throw Error('Missing material: ' + src);
    if (!catalogue.dimensions[src]) throw Error('Missing frame: ' + src);
    return catalogue.dimensions[src];
  });
  const posters = images.map(
    (src) => catalogue.videoPosters.find((item) => item.video === src)?.poster || null
  );
  return { key, name, images, url: externalUrl, sizes, posters };
});
const { media } = require('./desk-media.cjs');
const bootstrap = fs
  .readFileSync(path.join(__dirname, 'entry-recovery.js'), 'utf8')
  .replace('__ENTRY_PROJECTS__', () => inScript(entries))
  .replace('__ENTRY_DESK__', () => inScript(media));
const css = [
  'portfolio',
  'entry-flow',
  'studio-fonts',
  'studio-home',
  'studio-process',
  'studio-about',
  'studio-nav',
  'studio-language',
  'studio-companion',
  'work-gallery',
];
const js = [
  'portfolio-i18n',
  'studio-composition',
  'studio-process',
  'studio-about',
  'studio-nav',
  'studio-language',
  'work-camera',
  'case-viewer',
  'work-gallery',
  'portfolio-ui',
  'entry-flow',
];
const linkList = entries
  .map(({ url, name }) => '<a href="' + escape(url) + '">' + escape(name) + ' ↗</a>')
  .join('\n      ');
const criticalImage = media.laptop;
// Original reference frames, explicitly requested by the user. See hero/walker/SOURCE.txt.
// Keep the original raster contour and droplets. Only its interior lettering
// is masked for translations; the English Loading artwork is wholly untouched.
const translatedBubble = (key) =>
  `<svg class="walker-translated-bubble" viewBox="0 0 320 170"><defs><mask id="walker-${key}-letter-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="170" style="mask-type:luminance"><rect width="320" height="170" fill="white"/><path d="M88 51 126 32 193 23 231 27 271 29 286 54 285 94 245 116 183 125 135 120 91 110Z" fill="black"/></mask></defs><image class="walker-source-bubble" href="/hero/walker/loading.webp" width="320" height="170" mask="url(#walker-${key}-letter-mask)"/><text x="190" y="95" text-anchor="middle" transform="rotate(-5 190 82)" data-walker-copy="${key}"></text></svg>`;
const walker = `<div id="loader-walker" data-frame="0" data-state="waiting" data-locale="en" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<img class="walker-frame" data-pose="${i}" src="/hero/walker/frame-${i + 1}.webp" width="320" height="408" alt="" decoding="async" fetchpriority="low" draggable="false">`).join('\n')}<span class="walker-bubble walker-scroll">${translatedBubble('scroll')}</span><span class="walker-controls" data-walker-copy="controls">use wasd</span></div>`;
const introSource = (name) => fs.readFileSync(path.join(__dirname, 'intro', name), 'utf8').trim();
const introCode = ['eye.js', 'gaze.js', 'intro.js'].map(introSource).join('\n');
if (/<\/script/i.test(introCode)) throw Error('Unsafe inline intro source');
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#080808">
  <meta name="robots" content="noindex,nofollow">
  <title>${escape(en['site.title'])}</title>
  <meta name="description" content="${escape(en['site.description'])}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <style>@font-face{font-family:StudioHand;font-style:normal;font-weight:400 600;font-display:swap;src:url(/assets/fonts/studio/caveat-latin.woff2) format("woff2")}${introSource('intro.css')}</style>
  <link rel="preload" href="/assets/fonts/studio/dm-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/studio/caveat-latin.woff2" as="font" type="font/woff2" crossorigin>
  <script>
    if (!/^\\/(work|stories)(?:\\/|$)/.test(location.pathname) && !new URLSearchParams(location.search).has('view')) {
      const preload = document.createElement('link');
      preload.rel = 'preload';
      preload.as = 'image';
      preload.type = 'image/webp';
      preload.imageSrcset = ${inScript(criticalImage.srcset)};
      preload.imageSizes = ${inScript(criticalImage.sizes)};
      preload.href = '/assets/studio/laptop-384.webp';
      preload.fetchPriority = 'high';
      document.head.append(preload);
    }
  </script>
  <noscript><style>#studio-loader,#loader-walker,#portfolio-root{display:none!important}html,body{overflow:auto!important}</style></noscript>
</head>
<body data-entry="loading">
  <main id="portfolio-root" inert></main>
  <section id="studio-loader" role="main" aria-label="Dumitru">
    <canvas aria-hidden="true"></canvas>
    <div class="intro-name"><span class="home-signature">Dumitru</span></div>
    <button type="button"><span>Skip intro</span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 10h14m-5.8-5.8 5.8 5.8-5.8 5.8"/></svg></button>
    <div class="intro-foot">
      <span role="status" id="intro-label">Loading</span>
      <progress aria-labelledby="intro-label" value="0" max="${js.length + 3}"></progress>
      <output aria-hidden="true">0%</output>
      <span class="intro-hint"></span>
    </div>
  </section>
  <script id="entry-recovery-bootstrap">
${bootstrap.trim()}
  </script>
  <script id="studio-intro-script">
(() => {
${introCode}
})();
  </script>
  ${css.map((name) => '<link rel="stylesheet" href="/' + name + '.css">').join('\n  ')}
  ${js.map((name) => '<script data-studio-core defer' + (name === 'entry-flow' ? ' fetchpriority="high"' : '') + ' src="/' + name + '.js"></script>').join('\n  ')}
  <script async fetchpriority="low" data-disable-auto-track="1" src="/_vercel/insights/script.js"></script>
  ${walker}
  <noscript>
    <main class="static-portfolio">
      <h1>Dumitru</h1>
      <p>${escape(en['site.description'])}</p>
      <nav aria-label="Selected work">
      ${linkList}
      </nav>
      <a href="mailto:andrusciac.dumitru@gmail.com">Email Dumitru</a>
    </main>
  </noscript>
</body>
</html>
`;
for (const name of ['index.html', '404.html']) {
  const target = path.join(site, name);
  if (!fs.existsSync(target) || read(name) !== html) fs.writeFileSync(target, html);
}
console.log('Static entry and project links built for ' + keys.size + ' projects.');

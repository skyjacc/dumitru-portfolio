/** Generate each localized URL, its discovery metadata, and the interactive studio shell. */
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '../site');
const read = (file) => fs.readFileSync(path.join(site, file), 'utf8');
const dictionaries = JSON.parse(read('locales.json'));
const { en, ro, ru } = dictionaries;
const copy = require('../authoring/pages.json');
const { createPageModel } = require('./page-model.cjs');
const catalogue = JSON.parse(read('portfolio-data.json'));
const projects = catalogue.projects.filter((project) => project.portfolioCase);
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
const model = createPageModel(copy, entries, dictionaries);
const { esc: escape } = model;
const pages = model.langs.flatMap((lang) => model.keys.map((id) => model.page(id, lang)));
const attributes = (attrs) =>
  Object.entries(attrs)
    .map(([k, v]) => k + '="' + escape(v) + '"')
    .join(' ');
const google = 'o5JQsLK2NmzmlNpHgo5bMlbALAHSEY4GY4R_kydcwq8';
const onDisk = (url) => (url === '/' ? 'index.html' : url.slice(1) + '.html');
function write(name, content) {
  const target = path.join(site, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!fs.existsSync(target) || read(name) !== content) fs.writeFileSync(target, content);
}
// Announce only the asset that dominates the requested scene.
function imagePreload(id, entry) {
  const hint = { rel: 'preload', as: 'image', type: 'image/webp', fetchpriority: 'high' };
  if (id === 'work') {
    hint.href = '/assets/previews/' + entries[0].key + '.webp';
  } else {
    const focused = id === 'about' || id === 'contact';
    const image = entry ? model.cover(entry) : focused ? media.phone : media.laptop;
    hint.imagesrcset = image.srcset;
    hint.imagesizes = focused ? image.focusSizes : image.sizes;
  }
  return '<link ' + attributes(hint) + '>';
}
// Original reference frames, explicitly requested by the user. See hero/walker/SOURCE.txt.
// Keep the original raster contour and droplets. Only its interior lettering
// is masked for translations; the English Loading artwork is wholly untouched.
const translatedBubble = (key) =>
  `<svg class="walker-translated-bubble" viewBox="0 0 320 170"><defs><mask id="walker-${key}-letter-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="170" style="mask-type:luminance"><rect width="320" height="170" fill="white"/><path d="M88 51 126 32 193 23 231 27 271 29 286 54 285 94 245 116 183 125 135 120 91 110Z" fill="black"/></mask></defs><image class="walker-source-bubble" href="/hero/walker/loading.webp" width="320" height="170" mask="url(#walker-${key}-letter-mask)"/><text x="190" y="95" text-anchor="middle" transform="rotate(-5 190 82)" data-walker-copy="${key}"></text></svg>`;
const walker = (home) =>
  `<div id="loader-walker" data-nosnippet data-frame="0" data-state="waiting" data-locale="en" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<img class="walker-frame" data-pose="${i}" ${home ? 'src' : 'data-walker-src'}="/hero/walker/frame-${i + 1}.webp" width="320" height="408" alt="" decoding="async" fetchpriority="low" draggable="false">`).join('\n')}<span class="walker-bubble walker-scroll">${translatedBubble('scroll')}</span><span class="walker-controls" data-walker-copy="controls">use wasd</span></div>`;
const introSource = (name) => fs.readFileSync(path.join(__dirname, 'intro', name), 'utf8').trim();
const introCode = ['eye.js', 'gaze.js', 'intro.js'].map(introSource).join('\n');
if (/<\/script/i.test(introCode)) throw Error('Unsafe inline intro source');
// Deep links never run the entrance. Leave its canvas and drawing code out of those responses.
const intro = (lang) => `  <section id="studio-loader" data-nosnippet role="main" aria-label="Dumitru">
    <canvas aria-hidden="true"></canvas>
    <div class="intro-name"><span class="home-signature">Dumitru</span></div>
    <button type="button"><span>${{ en: 'Skip intro', ro: 'Sari peste intro', ru: 'Пропустить заставку' }[lang]}</span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 10h14m-5.8-5.8 5.8 5.8-5.8 5.8"/></svg></button>
    <div class="intro-foot">
      <span role="status" id="intro-label">${{ en: 'Loading', ro: 'Se încarcă', ru: 'Загрузка' }[lang]}</span>
      <progress aria-labelledby="intro-label" value="0" max="${js.length + 3}"></progress>
      <output aria-hidden="true">0%</output>
      <span class="intro-hint"></span>
    </div>
  </section>
  <script id="studio-intro-script">
(() => {
${introCode}
})();
  </script>`;
for (const page of pages) {
  const { lang, id } = page;
  const entry = entries.find((item) => item.key === id);
  const words = copy[lang].pages[id];
  const cyrillicStep = lang === 'ru' && id === 'process';
  const textFont = cyrillicStep ? 'manrope-cyrillic' : 'fonts/studio/dm-sans-latin';
  const headingFont = cyrillicStep ? 'caveat-cyrillic' : 'caveat-latin';
  if (
    !words.title ||
    !words.heading ||
    !words.description ||
    !words.paragraphs.length ||
    (entry && (entry.images.length !== words.alt?.length || words.alt.some((text) => !text)))
  ) {
    throw Error('Incomplete content at ' + page.path);
  }
  const html = `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#080808">
  <title>${escape(page.title)}</title>
  ${page.metas.map((attrs) => '<meta ' + attributes(attrs) + '>').join('\n  ')}
  ${page.links.map((attrs) => '<link ' + attributes(attrs) + '>').join('\n  ')}
  ${page.path === '/' ? '<meta name="google-site-verification" content="' + google + '">' : ''}
  <script type="application/ld+json" id="page-schema">${inScript(page.schema)}</script>
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  ${id === 'home' ? '<style>@font-face{font-family:StudioHand;font-style:normal;font-weight:400 600;font-display:swap;src:url(/assets/fonts/studio/caveat-latin.woff2) format("woff2")}' + introSource('intro.css') + '</style>' : '<style>html,body{margin:0;background:#080808;color:#f1eee8}</style>'}
  <link rel="preload" href="/assets/${textFont}.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/studio/${headingFont}.woff2" as="font" type="font/woff2" crossorigin>
  ${imagePreload(id, entry)}
  <noscript><style>#studio-loader,#loader-walker,#portfolio-root{display:none!important}html,body{overflow:auto!important}</style></noscript>
</head>
<body data-entry="loading" data-page="${id}">
  <main id="portfolio-root" inert></main>
  <script id="entry-recovery-bootstrap">
${bootstrap.trim()}
  </script>
${id === 'home' ? intro(lang) : ''}
  ${css.map((name) => '<link rel="stylesheet" href="/' + name + '.css">').join('\n  ')}
  ${js.map((name) => '<script data-studio-core defer' + (name === 'entry-flow' ? ' fetchpriority="high"' : '') + ' src="/' + name + '.js"></script>').join('\n  ')}
  <script async fetchpriority="low" data-disable-auto-track="1" src="/_vercel/insights/script.js"></script>
  ${walker(id === 'home')}
  <article class="static-portfolio" id="reading" role="main">
      ${page.article()}
  </article>
  <script>
    // The full page is the default when scripts are disabled.
    (() => {
      const reading = document.getElementById('reading');
      const dialog = document.createElement('dialog');
      dialog.id = 'text-view';
      dialog.setAttribute('aria-labelledby', 'reading-heading');
      dialog.innerHTML = '<form method="dialog"><button autofocus type="submit">${escape(copy[lang].close)}</button></form>';
      reading.removeAttribute('role');
      reading.before(dialog);
      dialog.append(reading);
      if (window.__portfolioEntryRecovery?.active) window.__portfolioEntryRecovery.revealPage();
    })();
  </script>
</body>
</html>
`;
  write(onDisk(page.path), html.replace(/^[ \t]+$/gm, ''));
}
write(
  '404.html',
  `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#080808">
  <title>404 · ${escape(copy.en.error)} | Dumitru</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/portfolio.css">
</head>
<body class="lost-page">
  <main class="static-portfolio">
    <span class="home-signature">Dumitru</span>
    <h1>404</h1>
    ${model.langs.map((lang) => '<section lang="' + lang + '"><h2>' + escape(copy[lang].error) + '</h2><a href="' + model.route('home', lang) + '">' + escape(dictionaries[lang]['ui.home']) + '</a> · <a href="' + model.route('work', lang) + '">' + escape(dictionaries[lang]['ui.work']) + '</a></section>').join('\n    ')}
  </main>
</body>
</html>
`
);
const urls = pages.map((page) => {
  const images = page.id === 'home' ? ['/assets/social/desk.jpg'] : page.images;
  return [
    '  <url>',
    '    <loc>' + escape(page.url) + '</loc>',
    ...images.map(
      (src) => '    <image:image><image:loc>' + escape(model.origin + src) + '</image:loc></image:image>'
    ),
    '  </url>',
  ].join('\n');
});
write(
  'sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    urls.join('\n') +
    '\n</urlset>\n'
);
write('robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + model.origin + '/sitemap.xml\n');
console.log(pages.length + ' pages, sitemap and 404 built for ' + keys.size + ' projects.');

// Captures SZGraph (https://szgraph.com) for the portfolio case.
// Output: authoring/szgraph/raw/*.png (source images for site/assets/projects/szgraph/)
// Run: node authoring/szgraph/capture.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs'),
  path = require('path');
const out = path.join(__dirname, 'raw');
fs.mkdirSync(out, { recursive: true });
const BASE = 'https://szgraph.com/en/eu';
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const shot = async (name, url, viewport, opts = {}) => {
    const page = await browser.newPage({
      viewport,
      deviceScaleFactor: opts.dpr || 1,
      hasTouch: viewport.width < 500,
      isMobile: viewport.width < 500,
    });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(opts.wait || 4000);
    if (opts.prepare) await opts.prepare(page);
    await page.screenshot({ path: path.join(out, name + '.png') });
    const info = { name, url: page.url(), title: await page.title() };
    await page.close();
    console.log(JSON.stringify(info));
    return info;
  };
  await shot('feed', BASE, { width: 1440, height: 1000 }, { wait: 6000 });
  // first item page linked from the feed, if any
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(5000);
  const links = await page
    .$$eval('a[href*="/item"], a[href*="/items/"]', (as) => as.map((a) => a.href))
    .catch(() => []);
  await page.close();
  console.log('item links', links.slice(0, 5));
  if (links[0]) await shot('item', links[0], { width: 1440, height: 1000 }, { wait: 6000 });
  await shot('subscription', BASE + '/subscription', { width: 1440, height: 1000 });
  await shot('mobile', BASE, { width: 390, height: 844 }, { wait: 6000, dpr: 2 });
  await browser.close();
})();

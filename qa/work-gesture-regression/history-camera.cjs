// Run with scripts/serve.py and Playwright installed or PLAYWRIGHT_MODULE set.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.REVIEW_ORIGIN || 'http://127.0.0.1:8943';

async function checkCamera() {
  const browser = await chromium.launch({ channel: process.env.CHANNEL });
  try {
    const page = await browser.newPage({
      viewport: { width: 1400, height: 900 },
      reducedMotion: 'reduce',
    });
    const settled = (mode) =>
      page.waitForFunction(
        (mode) =>
          window.portfolioEntry?.ready &&
          portfolioEntry.mode === mode &&
          !portfolioEntry.pending &&
          portfolioRuntime?.ready &&
          !portfolioRuntime.moving,
        mode
      );
    const camera = () => page.evaluate(() => portfolioRuntime.camera);
    await page.goto(origin + '/?view=work', { waitUntil: 'commit' });
    await settled('work');
    const overview = await page.evaluate(() => portfolioRuntime.workOverviewCamera);
    await page.mouse.move(710, 460);
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, -150);
      await page.waitForTimeout(70);
    }
    await page.waitForFunction((fit) => {
      const { moving, camera } = portfolioRuntime;
      return !moving && camera.zoom > fit * 2.5 && history.state.portfolioScene.camera?.zoom === camera.zoom;
    }, overview.zoom);
    const zoomed = await camera();
    const project = page.locator('#portfolio-root a[href="/work/szgraph"]');
    await project.focus();
    await page.keyboard.press('Enter');
    await settled('detail');
    await page.goBack();
    await settled('work');
    assert.deepEqual(await camera(), zoomed, 'Back must restore pan and zoom');

    // Simulate older history entries and a damaged snapshot in the current format.
    for (const kind of ['unverified', 'invalid']) {
      await page.evaluate(
        ({ kind, zoomed }) => {
          const state = history.state;
          const scene = { ...state.portfolioScene, cameraSettled: true, camera: zoomed };
          if (kind === 'unverified') delete scene.cameraSettled;
          else scene.camera.x = NaN;
          history.replaceState({ ...state, portfolioScene: scene }, '');
          history.pushState(state, '');
        },
        { kind, zoomed }
      );
      await page.goBack();
      await settled('work');
      assert.deepEqual(await camera(), overview, kind + ' camera must fall back to overview');
    }
    console.log('PASS Work history: zoom, pan, unverified and invalid snapshots');
  } finally {
    await browser.close();
  }
}

checkCamera().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

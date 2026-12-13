/* Real-site smoke checks for the living-sketch resident.
 * Run with a served site: REVIEW_ORIGIN=http://127.0.0.1:8943 node qa/resident/redesign-smoke.cjs */
const fs = require('node:fs'),
  path = require('node:path');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.REVIEW_ORIGIN || 'http://127.0.0.1:8943';
const out = path.join(__dirname, 'redesign');
fs.mkdirSync(out, { recursive: true });
const configs = [
  { name: 'desktop', engine: 'chromium', width: 1440, height: 900 },
  { name: 'mobile-webkit', engine: 'webkit', width: 390, height: 844, touch: true },
];
(async () => {
  const report = [];
  let failed = 0;
  for (const config of configs) {
    const browser = await pw[config.engine].launch({
      headless: true,
      ...(config.engine === 'chromium' ? { channel: process.env.CHANNEL } : {}),
    });
    const page = await browser.newPage({
      viewport: { width: config.width, height: config.height },
      hasTouch: !!config.touch,
      isMobile: !!config.touch,
      deviceScaleFactor: 2,
    });
    const checks = [],
      errors = [],
      check = (name, pass, data) => {
        checks.push({ name, pass: !!pass, data });
        if (!pass) {
          failed++;
          console.log(`FAIL ${config.name}: ${name}`, JSON.stringify(data)?.slice(0, 400));
        }
      };
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text());
    });
    const state = () => page.evaluate(() => portfolioCompanion.getState());
    const settle = (mode) =>
      page.waitForFunction(
        (mode) => portfolioEntry.mode === mode && !portfolioEntry.pending && !portfolioRuntime.moving,
        mode,
        { timeout: 30000 }
      );
    const headPoint = () =>
      page.evaluate(() => {
        const r = document.querySelector('#work-companion [data-resident-hit=head]').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
    // Size vs camera: the resident's on-screen height must scale with the Work camera zoom.
    const size = () =>
      page.evaluate(() => ({
        h: document.querySelector('#work-companion').getBoundingClientRect().height,
        zoom: portfolioRuntime.camera?.zoom || portfolioWorkGeometry()?.unitScale,
        state: (({ action, anchor, position, hiddenReason, selected, active }) => ({
          action,
          anchor,
          position,
          hiddenReason,
          selected,
          active,
        }))(portfolioCompanion.getState()),
        vis: document.querySelector('#work-companion').dataset.visible,
        entry: document.body.dataset.entry,
      }));
    const wheel = async (dy, n = 5) => {
      await page.mouse.move(config.width * 0.5, config.height * 0.5);
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel(0, dy);
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(1100);
    };
    const zoomCheck = async (name, act) => {
      const a = await size();
      await act();
      const b = await size();
      const want = b.zoom / a.zoom,
        got = b.h / a.h;
      check(name, Math.abs(want - 1) > 0.15 && Math.abs(got / want - 1) < 0.04, {
        before: a,
        after: b,
        want: +want.toFixed(3),
        got: +got.toFixed(3),
      });
    };
    const waitAction = (ids, ms = 8000) =>
      page
        .waitForFunction((ids) => ids.includes(portfolioCompanion.getState().action), ids, { timeout: ms })
        .then(
          () => true,
          () => false
        );
    try {
      await page.goto(origin);
      await page.waitForFunction(() => window.portfolioLoader?.getState().phase === 'complete', null, {
        timeout: 60000,
      });
      await page.evaluate(() => {
        portfolioEntry.enterWork();
      });
      await settle('work');
      await page.waitForFunction(() => window.portfolioCompanion);
      await page.waitForTimeout(900);
      let s = await state();
      check(
        'Work: resident visible and interactive',
        s.active &&
          s.mode === 'work' &&
          (await page.locator('#work-companion').getAttribute('data-visible')) === 'true',
        { active: s.active, reason: s.hiddenReason }
      );
      check(
        'Work: 48 rig actions and mood exposed',
        (await page.evaluate(() => StudioCharacterRig.actions.length)) === 48 && Number.isFinite(s.mood?.joy),
        s.mood
      );
      await page.screenshot({ path: path.join(out, `${config.name}-work.png`) });
      const zoom0 = (await size()).zoom;
      if (!config.touch) {
        // Paused so a scene cannot walk him off-camera between the checks.
        await page.evaluate(() => portfolioCompanion.pause(true));
        await zoomCheck('Wheel zoom out: resident shrinks with the cards', () => wheel(200));
        await zoomCheck('Wheel zoom in: resident grows with the cards', () => wheel(-200));
        await page.evaluate(() => portfolioCompanion.pause(false));
        const h0 = await headPoint();
        await page.mouse.click(h0.x, h0.y);
        await page.waitForTimeout(60);
        check('Press before zoom selects', (await state()).selected, {});
        await zoomCheck('Selected (after a press) still scales with zoom', () => wheel(200));
        if ((await state()).selected) await page.keyboard.press('Escape');
        await zoomCheck('Zoom back after selection', () => wheel(-200));
        await page.waitForTimeout(1500);
        const z = await size();
        check('Camera back at the overview zoom', Math.abs(z.zoom / zoom0 - 1) < 0.03, {
          zoom0,
          now: z.zoom,
        });
      }
      // Pause leaves no frame loop.
      await page.evaluate(() => portfolioCompanion.pause(true));
      await page.waitForTimeout(600);
      s = await state();
      check('Paused resident schedules no frames', !s.frameScheduled && !s.life.frameScheduled, {
        frame: s.frameScheduled,
        life: s.life.frameScheduled,
      });
      await page.evaluate(() => portfolioCompanion.pause(false));
      await page.evaluate(() => portfolioCompanion.seed(7));
      // Press: reaction + selection.
      const head = await headPoint();
      if (config.touch) await page.touchscreen.tap(head.x, head.y);
      else await page.mouse.click(head.x, head.y);
      await page.waitForTimeout(250);
      s = await state();
      check(
        'Press greets and selects',
        s.selected &&
          ['wave', 'nod', 'surprise', 'laugh', 'bow', 'shrug', 'annoyed', 'yawn', 'look'].includes(s.action),
        { selected: s.selected, action: s.action }
      );
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      s = await state();
      check('Escape cancels selection', !s.selected, { selected: s.selected });
      if (!config.touch) {
        // Keyboard walk.
        await page.evaluate(() => document.querySelector('#work-companion').focus());
        const before = (await state()).position;
        await page.keyboard.press('Shift+ArrowLeft');
        const walked = await waitAction(['walk', 'turn'], 1500);
        await page.waitForTimeout(1200);
        const after = (await state()).position;
        check('Arrow key walks the resident', walked && after.x < before.x - 10, { before, after, walked });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
        s = await state();
        check('Enter greets and selects', s.selected, { selected: s.selected, action: s.action });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1500);
        // Drag and throw.
        const p = await headPoint();
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        for (let i = 1; i <= 10; i++) {
          await page.mouse.move(p.x + i * 12, p.y + i * 3);
          await page.waitForTimeout(16);
        }
        s = await state();
        check('Dragging dangles the resident', s.dragging && s.action === 'lift', {
          dragging: s.dragging,
          action: s.action,
        });
        await zoomCheck('Zoom while dragging rescales the carried resident', async () => {
          for (let i = 0; i < 4; i++) {
            await page.mouse.wheel(0, 200);
            await page.waitForTimeout(40);
          }
          await page.waitForTimeout(900);
        });
        for (let i = 0; i < 4; i++) {
          await page.mouse.wheel(0, -200);
          await page.waitForTimeout(40);
        }
        await page.waitForTimeout(900);
        await page.screenshot({ path: path.join(out, `${config.name}-dangle.png`) });
        for (let i = 1; i <= 6; i++) {
          await page.mouse.move(p.x + 120 + i * 45, p.y + 30 - i * 10);
          await page.waitForTimeout(12);
        }
        await page.mouse.up();
        await page.waitForTimeout(60);
        s = await state();
        check('Release throws into a ballistic flight', !!s.flight || ['land', 'tumble'].includes(s.action), {
          flight: s.flight,
          action: s.action,
        });
        const landed = await page
          .waitForFunction(
            () => {
              const s = portfolioCompanion.getState();
              return !s.flight && !s.dragging && !['lift', 'land', 'tumble'].includes(s.action);
            },
            null,
            { timeout: 6000 }
          )
          .then(
            () => true,
            () => false
          );
        s = await state();
        check(
          'Flight ends standing inside the viewport',
          landed &&
            s.position.x > 0 &&
            s.position.x < config.width &&
            s.position.y > 0 &&
            s.position.y < config.height,
          { position: s.position, action: s.action }
        );
      } else {
        const p = await headPoint();
        await page.touchscreen.tap(p.x, p.y);
        await page.waitForTimeout(200);
        await page.touchscreen.tap(config.width * 0.5, config.height * 0.72);
        await page.waitForTimeout(2200);
        s = await state();
        check('Touch: second tap sends the resident somewhere', !s.selected, {
          selected: s.selected,
          position: s.position,
        });
      }
      // Reduced motion.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(400);
      s = await state();
      check(
        'Reduced motion: still stance and no blinking',
        ['idle', 'look'].includes(s.action) &&
          (await page.locator('#work-companion').getAttribute('data-blinking')) !== 'true',
        { action: s.action }
      );
      if (!config.touch) {
        const p = await headPoint();
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) {
          await page.mouse.move(p.x + i * 20, p.y);
          await page.waitForTimeout(16);
        }
        await page.mouse.up();
        await page.waitForTimeout(80);
        s = await state();
        check('Reduced motion: release places without flight', !s.flight, {
          flight: s.flight,
          action: s.action,
        });
      }
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      // Every project: decorative Detail with its motif.
      const keys = await page.evaluate(() => (portfolioWorkGeometry()?.projects || []).map((p) => p.key));
      const motifs = await page.evaluate(() => StudioCharacterLife.config.motifs);
      for (const key of keys) {
        await page.evaluate((key) => portfolioEntry.open(key), key);
        await settle('detail');
        const expected = (motifs[key] || motifs.default).detail;
        const accepted = key === 'andra' ? [expected, 'fetch', 'carryFlower'] : [expected];
        const ok = await page
          .waitForFunction(
            (ids) => {
              const s = portfolioCompanion.getState();
              return ids.includes(s.life.activity) || ids.some((id) => s.life.history.includes(id));
            },
            accepted,
            { timeout: 12000 }
          )
          .then(
            () => true,
            () => false
          );
        s = await state();
        check(`${key}: Detail reacts with ${expected}`, ok, {
          activity: s.life.activity,
          history: s.life.history,
          reason: s.hiddenReason,
        });
        check(
          `${key}: Detail is decorative`,
          (await page.locator('#work-companion').getAttribute('tabindex')) === '-1',
          {}
        );
        if (key === keys[0])
          await page.screenshot({ path: path.join(out, `${config.name}-detail-${key}.png`) });
        await page.evaluate(() => portfolioEntry.enterWork());
        await settle('work');
      }
      check('No page or console errors', errors.length === 0, errors);
    } catch (error) {
      check('Run completed', false, error.message);
    }
    report.push({ config, checks, errors });
    await browser.close();
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  const total = report.reduce((n, r) => n + r.checks.length, 0);
  console.log(`${total - failed}/${total} checks passed`);
  process.exit(failed ? 1 : 0);
})();

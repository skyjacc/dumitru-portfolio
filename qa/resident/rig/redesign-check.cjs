/* Geometry checks for the living-sketch rig. Run: node qa/resident/rig/redesign-check.cjs */
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../../..');
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }),
    page = await browser.newPage({ viewport: { width: 1500, height: 1500 }, deviceScaleFactor: 1.5 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setContent(`<style>body{margin:0;background:#080808;color:#9d9a92;font:12px system-ui}main{display:grid;grid-template-columns:repeat(8,1fr);gap:6px;padding:10px}
 section{position:relative;height:170px;border-bottom:1px solid #1c1c1c}.frame{position:relative;width:96px;height:160px;margin:0 auto}.frame>div{position:absolute;inset:0;color:#e9e4d6}
 p{position:absolute;left:4px;top:2px;margin:0}</style><main></main>`);
  await page.addScriptTag({ path: path.join(root, 'site/studio-character-rig.js') });
  const result = await page.evaluate(() => {
    const failures = [],
      main = document.querySelector('main'),
      L = StudioCharacterRig.lengths;
    const expected = {
      torso: L.torso,
      leftUpperArm: L.upperArm,
      leftForearm: L.forearm,
      rightUpperArm: L.upperArm,
      rightForearm: L.forearm,
      leftThigh: L.thigh,
      leftShin: L.shin,
      rightThigh: L.thigh,
      rightShin: L.shin,
    };
    const scratch = document.createElement('div');
    scratch.style.cssText = 'position:absolute;left:-400px;width:96px;height:160px';
    document.body.append(scratch);
    const idleRig = StudioCharacterRig.create(scratch),
      idle = idleRig.render({ action: 'idle', phase: 'perform', progress: 0 }).joints;
    let checks = 0;
    const required = [
      'idle',
      'walk',
      'turn',
      'lift',
      'land',
      'tumble',
      'look',
      'wave',
      'nod',
      'surprise',
      'laugh',
      'shrug',
      'bow',
      'annoyed',
      'dizzy',
      'yawn',
      'work',
      'sketch',
      'note',
      'chart',
      'photo',
      'coffee',
      'read',
      'stretch',
      'sit',
      'sleep',
      'phone',
      'meditate',
      'pushups',
      'squat',
      'balance',
      'game',
      'controller',
      'sword',
      'celebrate',
      'dance',
      'kick',
      'pen',
      'plane',
      'crumple',
      'juggle',
      'paint',
      'inspect',
      'measure',
      'peek',
      'fetch',
      'carryFlower',
      'fix',
    ];
    for (const id of required)
      if (!StudioCharacterRig.actions.includes(id)) failures.push(`missing action ${id}`);
    if (L.torso !== 48 || L.thigh !== 35 || L.shin !== 36) failures.push('unexpected bone lengths');
    for (const action of StudioCharacterRig.actions) {
      const section = document.createElement('section');
      section.innerHTML = `<p>${action}</p><div class="frame"><div class="fx"></div><div class="fig"></div></div>`;
      main.append(section);
      const rig = StudioCharacterRig.create(section.querySelector('.fig'), {
        fixtureHost: section.querySelector('.fx'),
      });
      for (const facing of [1, -1])
        for (const phase of ['prepare', 'perform', 'finish'])
          for (const progress of [0, 0.13, 0.25, 0.5, 0.75, 0.9, 1]) {
            const m = rig.render({
              action,
              phase,
              progress,
              elapsed: progress * 4000,
              variant: 1,
              repeats: 3,
              facing,
              token: 1,
              clock: 0,
              swing: 0.3,
              wind: 0.5,
            });
            checks++;
            const tag = `${action}/${phase}/${progress}/${facing}`;
            if (!['ground', 'seat', 'free'].includes(m.root)) failures.push(`${tag}: no root`);
            for (const [k, v] of Object.entries(m.joints))
              if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) failures.push(`${tag}: NaN ${k}`);
            for (const [k, v] of Object.entries(expected))
              if (Math.abs(m.bones[k] - v) > 0.02) failures.push(`${tag}: bone ${k}=${m.bones[k]}`);
            if (
              m.root === 'ground' &&
              !m.airborne &&
              phase === 'perform' &&
              !['lift', 'tumble'].includes(action)
            ) {
              const low = Math.max(m.joints.leftFoot.y, m.joints.rightFoot.y);
              if (Math.abs(low - 188) > 0.6) failures.push(`${tag}: grounded foot at ${low.toFixed(2)}`);
            }
            if (m.handProp) {
              const h = m.joints[m.handProp.hand === 'left' ? 'leftHand' : 'rightHand'];
              if (Math.hypot(h.x - m.handProp.anchor.x, h.y - m.handProp.anchor.y) > 0.5)
                failures.push(`${tag}: prop detached`);
            }
            if (phase === 'finish' && progress === 1 && facing === 1 && !['carryFlower'].includes(action)) {
              let worst = 0;
              for (const k of Object.keys(idle))
                worst = Math.max(worst, Math.hypot(idle[k].x - m.joints[k].x, idle[k].y - m.joints[k].y));
              if (worst > 1.5) failures.push(`${tag}: finish ends ${worst.toFixed(2)} from idle`);
            }
          }
      rig.render({
        action,
        phase: 'perform',
        progress: 0.5,
        elapsed: 2000,
        variant: 1,
        repeats: 3,
        facing: 1,
        token: 2,
        clock: 0,
        swing: 0.3,
        wind: 0.5,
      });
    }
    return { failures, checks, actions: StudioCharacterRig.actions.length };
  });
  await page.screenshot({ path: path.join(__dirname, 'redesign-sheet.png'), fullPage: true });
  await browser.close();
  const failures = [...result.failures, ...errors];
  for (const f of failures.slice(0, 60)) console.log('FAIL', f);
  console.log(`${result.actions} actions, ${result.checks} poses, ${failures.length} failures`);
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

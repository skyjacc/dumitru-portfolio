/* Synthetic trajectories. No source footage or pointer recordings are needed. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../../scripts/intro/gaze.js'), 'utf8');
const createGaze = vm.runInNewContext(source + '\ncreateGaze');

function run(hz, seconds, target, touch = false) {
  const gaze = createGaze();
  const frames = [];
  const step = 1000 / hz;
  for (let i = 0; i < Math.round(hz * seconds); i++) {
    const ms = i * step;
    const xy = target(i, ms);
    if (xy) gaze.aim(500 + 385 * xy[0], 350 + 315 * xy[1], 1000, 700, ms, touch);
    const frame = gaze.pose(ms, step, 0, false);
    for (const n of Object.values(frame)) assert.ok(Number.isFinite(n));
    assert.ok(frame.open >= 0 && frame.open <= 1);
    assert.ok(Math.abs(frame.x) < 1.06 && Math.abs(frame.y) < 1.06);
    frames.push(frame);
  }
  return frames;
}

const lags = [];
for (const hz of [30, 60, 90, 120, 144]) {
  const sweep = (ms) => Math.min(0.8, -0.8 + 0.0016 * Math.max(0, ms - 600));
  const trace = run(hz, 2.4, (_, ms) => [sweep(ms), -0.6]);
  const at = Math.round(hz * 1.4);
  const lag = (sweep((at * 1000) / hz) - trace[at].x) / 0.0016;
  assert.ok(lag >= 128 && lag <= 176, 'sweep must trail the cursor at ' + hz + ' Hz');
  assert.ok(Math.abs(trace.at(-1).x - 0.8) < 0.015, 'settle without drift');
  lags.push(lag);
}
assert.ok(Math.max(...lags) - Math.min(...lags) < 20, 'duration is independent of refresh rate');
const turn = run(60, 2, (i) => [i >= 40 && i < 48 ? 1 : -1, 0]);
assert.ok(turn[49].x > turn[47].x, 'keep some velocity when reversing');
assert.ok(turn[55].x < turn[47].x, 'reverse smoothly');
const cross = run(60, 2, (i) => [i === 50 ? 0 : i < 50 ? -1 : 1, 0]);
assert.ok(
  cross.slice(40).every((frame) => frame.open === 1),
  'no reflex on a fast pass'
);
const focus = run(60, 3.2, (i) => [i < 90 ? -1 : 0, 0]);
assert.ok(focus[100].open < 0.1 && focus[110].open > 0.98, 'brief fixation blink');
assert.ok(focus[85].pupil > 0.49 && focus[110].pupil < 0.31, 'separate pupil contraction');
assert.ok(focus[110].split > 0.5 && focus[165].split < 0.03, 'fringe resolves on a still target');
const tap = run(60, 4.7, (i) => (i === 1 ? [1, 0] : null), true);
assert.ok(tap[90].x > 0.97 && tap.at(-1).x < 0.85, 'touch releases back to idle');
const gaze = createGaze();
gaze.aim(1, 1, 640, 420, 0, false);
assert.deepEqual(gaze.pose(100, 16, 0, true), gaze.pose(8000, 5500, 0, true), 'reduced motion is static');
assert.equal(gaze.pose(1700, 16, 180, false).open, 0, 'closed at handoff');
console.log('Gaze timing, reversal, blink, touch and reduced motion passed at 30–144 Hz.');

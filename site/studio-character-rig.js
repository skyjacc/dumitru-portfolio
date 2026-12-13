/* Living-sketch resident (direction A, 2026-12-02).
 * Pure geometry and drawing: the caller owns time, place and lifecycle. No timers or RAF here.
 * Poses are joint angles (0 = straight down, + = toward the facing direction); arms are relative
 * to the torso, legs are world angles. Interpolating angles keeps elbows and knees from flipping. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg',
    W = 120,
    H = 200,
    FLOOR = 188,
    SEAT = 150,
    TAU = Math.PI * 2;
  const L = Object.freeze({ torso: 48, upperArm: 26, forearm: 25, thigh: 35, shin: 36, neck: 7, head: 14 });
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
    mix = (a, b, t) => a + (b - a) * t,
    ease = (t) => (t = clamp(t)) * t * (3 - 2 * t);
  const P = (x, y) => ({ x, y }),
    add = (a, b) => P(a.x + b.x, a.y + b.y),
    lerp = (a, b, t) => P(mix(a.x, b.x, t), mix(a.y, b.y, t));
  const dirv = (a, l) => P(Math.sin(a) * l, Math.cos(a) * l),
    dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const r3 = (n) => Math.round(n * 1000) / 1000,
    ps = (p) => `${r3(p.x)} ${r3(p.y)}`,
    clone = (o) => JSON.parse(JSON.stringify(o));
  const windowed = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c))),
    pulse = (t) => Math.sin(Math.PI * clamp(t));
  const ACCENT = 'var(--resident-accent, #e2553a)';

  const actions = [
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
  const footprints = Object.fromEntries(
    actions.map((a) => [a, { left: 18, top: 8, right: 104, bottom: 195 }])
  );
  ['work', 'game', 'sketch'].forEach((a) => (footprints[a] = { left: 20, top: 26, right: 150, bottom: 195 }));
  Object.assign(footprints, {
    chart: { left: 16, top: 8, right: 124, bottom: 195 },
    paint: { left: 16, top: 8, right: 118, bottom: 195 },
    coffee: { left: 18, top: 8, right: 110, bottom: 195 },
    sword: { left: -6, top: -4, right: 176, bottom: 195 },
    pushups: { left: -16, top: 40, right: 120, bottom: 195 },
    juggle: { left: 8, top: -26, right: 118, bottom: 195 },
    stretch: { left: 8, top: -8, right: 112, bottom: 195 },
    plane: { left: 8, top: 8, right: 182, bottom: 195 },
    kick: { left: 10, top: 8, right: 176, bottom: 195 },
    dance: { left: 6, top: -4, right: 114, bottom: 195 },
    celebrate: { left: 10, top: -14, right: 110, bottom: 195 },
    measure: { left: 18, top: 8, right: 116, bottom: 195 },
    sleep: { left: 20, top: 20, right: 104, bottom: 195 },
    meditate: { left: 14, top: 40, right: 108, bottom: 195 },
  });

  // ---------- pose model ----------
  function base(o = {}) {
    return Object.assign(
      {
        root: 'ground',
        hip: P(58, 117),
        lean: 0.04,
        tilt: 0.06,
        la: [-0.1, 0.24],
        ra: [0.1, 0.3],
        ll: [0.1, -0.03],
        rl: [-0.09, -0.04],
        face: 'neutral',
        prop: null,
        propHand: 'right',
        propAngle: 0,
        secondary: null,
        secondaryHand: 'left',
        secondaryAngle: 0,
        particles: [],
        accent: [],
        fixture: null,
        fx: null,
        grip: false,
        plant: ['leftFoot', 'rightFoot'],
        air: 0,
        headShift: 0,
        headLift: 0,
        wind: 0,
        rotate: 0,
      },
      o
    );
  }
  function ikAngles(root, target, a, b, bend, baseAngle) {
    const dx = target.x - root.x,
      dy = target.y - root.y,
      raw = Math.hypot(dx, dy) || 1e-4,
      d = clamp(raw, Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const toward = Math.atan2(dx, dy),
      A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)),
      C = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    return [toward + bend * A - baseAngle, -bend * (Math.PI - C)];
  }
  const shoulderOf = (p) => P(p.hip.x + Math.sin(p.lean) * L.torso, p.hip.y - Math.cos(p.lean) * L.torso);
  function legFK(hip, s) {
    const k = add(hip, dirv(s[0], L.thigh));
    return [k, add(k, dirv(s[0] + s[1], L.shin))];
  }
  function armFK(sh, s, lean) {
    const e = add(sh, dirv(s[0] + lean, L.upperArm));
    return [e, add(e, dirv(s[0] + lean + s[1], L.forearm))];
  }
  function plantPoints(p) {
    const out = {},
      [, lf] = legFK(p.hip, p.ll),
      [, rf] = legFK(p.hip, p.rl);
    out.leftFoot = lf;
    out.rightFoot = rf;
    const sh = shoulderOf(p);
    if (Array.isArray(p.la)) out.leftHand = armFK(sh, p.la, p.lean)[1];
    if (Array.isArray(p.ra)) out.rightHand = armFK(sh, p.ra, p.lean)[1];
    return out;
  }
  function ground(p) {
    p.hip = { x: p.hip.x, y: 0 };
    const pts = plantPoints(p);
    let low = -Infinity;
    for (const k of p.plant || []) if (pts[k]) low = Math.max(low, pts[k].y);
    if (!Number.isFinite(low)) low = Math.max(pts.leftFoot.y, pts.rightFoot.y);
    p.hip.y = FLOOR - low;
  }
  function resolve(raw) {
    if (raw._r) return raw;
    const p = base(raw);
    p.hip = P(p.hip.x, p.hip.y);
    if (p.root === 'seat') p.hip.y = raw.seatY ?? SEAT;
    const leg = (s) => (Array.isArray(s) ? s : ikAngles(p.hip, s, L.thigh, L.shin, s.bend ?? 1, 0));
    if (p.root !== 'ground') {
      p.ll = leg(p.ll);
      p.rl = leg(p.rl);
    } else {
      p.ll = Array.isArray(p.ll) ? p.ll : [0.1, -0.03];
      p.rl = Array.isArray(p.rl) ? p.rl : [-0.09, -0.04];
      ground(p);
    }
    p.hip.y -= p.air || 0;
    const sh = shoulderOf(p),
      arm = (s) => (Array.isArray(s) ? s : ikAngles(sh, s, L.upperArm, L.forearm, s.bend ?? -1, p.lean));
    p.la = arm(p.la);
    p.ra = arm(p.ra);
    p._r = true;
    return p;
  }
  const mixA = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  function blend(a, b, t, meta) {
    a = resolve(a);
    b = resolve(b);
    t = clamp(t);
    const out = { ...(meta || (t < 0.5 ? a : b)) };
    out.hip = lerp(a.hip, b.hip, t);
    for (const k of [
      'lean',
      'tilt',
      'headShift',
      'headLift',
      'wind',
      'rotate',
      'propAngle',
      'secondaryAngle',
    ])
      out[k] = mix(a[k] || 0, b[k] || 0, t);
    for (const k of ['la', 'ra', 'll', 'rl']) out[k] = mixA(a[k], b[k], t);
    if (a.root === 'ground' && b.root === 'ground' && !out.air) {
      out.plant = b.plant;
      ground(out);
    }
    out._r = true;
    return out;
  }
  // Raw keyframes: angles and IK targets interpolate separately, before resolving.
  function mixRaw(a, b, t) {
    t = clamp(t);
    const out = { ...(t < 0.5 ? a : b) };
    if (a.hip && b.hip) out.hip = lerp(a.hip, b.hip, t);
    for (const k of ['lean', 'tilt', 'air', 'headShift', 'headLift', 'propAngle', 'secondaryAngle', 'wind'])
      if (k in a || k in b) out[k] = mix(a[k] ?? base()[k], b[k] ?? base()[k], t);
    for (const k of ['la', 'ra', 'll', 'rl']) {
      const x = a[k] ?? base()[k],
        y = b[k] ?? base()[k];
      if (Array.isArray(x) && Array.isArray(y)) out[k] = mixA(x, y, t);
      else if (!Array.isArray(x) && !Array.isArray(y)) out[k] = { ...lerp(x, y, t), bend: y.bend };
      else out[k] = t < 0.5 ? x : y;
    }
    return out;
  }
  function keyed(t, frames) {
    if (t <= frames[0][0]) return frames[0][1];
    for (let i = 1; i < frames.length; i++)
      if (t <= frames[i][0]) {
        const [t0, a] = frames[i - 1],
          [t1, b] = frames[i];
        return mixRaw(a, b, ease((t - t0) / (t1 - t0)));
      }
    return frames[frames.length - 1][1];
  }
  function joints(p) {
    const hip = p.hip,
      shoulder = shoulderOf(p),
      ht = p.lean + p.tilt;
    const neck = P(
      shoulder.x + Math.sin(ht) * L.neck,
      shoulder.y - Math.cos(ht) * L.neck + (p.headLift || 0) * 0.35
    );
    const head = P(
      neck.x + Math.sin(ht) * 13 + (p.headShift || 0),
      neck.y - Math.cos(ht) * 13 + (p.headLift || 0) * 0.65
    );
    const [leftElbow, leftHand] = armFK(shoulder, p.la, p.lean),
      [rightElbow, rightHand] = armFK(shoulder, p.ra, p.lean);
    const [leftKnee, leftFoot] = legFK(hip, p.ll),
      [rightKnee, rightFoot] = legFK(hip, p.rl);
    return {
      hip,
      shoulder,
      neck,
      head,
      leftElbow,
      leftHand,
      rightElbow,
      rightHand,
      leftKnee,
      leftFoot,
      rightKnee,
      rightFoot,
    };
  }
  const headOf = (raw) => joints(resolve(raw)).head;
  const stars = (h, t, n = 3) =>
    Array.from({ length: n }, (_, i) => {
      const a = t * 4.2 + (i * TAU) / n;
      return {
        kind: 'star',
        x: h.x + Math.cos(a) * 15,
        y: h.y - 13 + Math.sin(a) * 4.5,
        angle: a * 40,
        accent: i === 0,
      };
    });

  // ---------- fixtures helpers ----------
  const CHART = [
    [0, 0.12],
    [0.2, 0.3],
    [0.38, 0.24],
    [0.56, 0.52],
    [0.74, 0.6],
    [1, 0.9],
  ];
  function chartTip(progress) {
    const n = clamp(progress) * (CHART.length - 1),
      i = Math.min(CHART.length - 2, Math.floor(n)),
      u = n - i,
      a = CHART[i],
      b = CHART[i + 1];
    return P(74 + mix(a[0], b[0], u) * 40, 91 - mix(a[1], b[1], u) * 28);
  }
  const STROKES = [
    [
      [78, 70],
      [86, 66],
      [95, 69],
      [104, 65],
    ],
    [
      [77, 82],
      [88, 78],
      [98, 84],
      [107, 79],
    ],
    [
      [80, 95],
      [90, 90],
      [100, 96],
    ],
  ];
  function strokeTip(progress) {
    const total = STROKES.length,
      n = clamp(progress) * total,
      i = Math.min(total - 1, Math.floor(n)),
      u = n - i,
      s = STROKES[i],
      m = u * (s.length - 1),
      j = Math.min(s.length - 2, Math.floor(m));
    return lerp(P(...s[j]), P(...s[j + 1]), m - j);
  }

  // ---------- clips ----------
  const C = {};
  const def = (id, perform, extra = {}) => (C[id] = { perform, ...extra });
  def('idle', (c) => base({ face: 'neutral' }));
  const walkPose = (c) => {
    const d = Number.isFinite(c.distance) ? c.distance : c.t * 58,
      u = d / 112;
    const leg = (x) => {
      x = ((x % 1) + 1) % 1;
      if (x < 0.5) return [0.36 * (1 - 4 * x), -0.06];
      const s = (x - 0.5) * 2;
      return [-0.36 + 0.72 * ease(s), -0.06 - 1.1 * Math.sin(Math.PI * s)];
    };
    const ll = leg(u),
      rl = leg(u + 0.5);
    return base({
      lean: 0.1,
      tilt: -0.02,
      ll,
      rl,
      la: [-ll[0] * 0.9, 0.4],
      ra: [-rl[0] * 0.9, 0.42],
      wind: 0.45,
    });
  };
  def('walk', walkPose);
  def('turn', (c) =>
    base({ lean: -0.03, tilt: -0.14 + 0.26 * pulse(c.p), hip: P(58 + 3 * pulse(c.p), 117) })
  );
  def('lift', (c) => {
    const sw = clamp(c.swing || 0, -1.2, 1.2),
      k = c.calm ? 0 : Math.max(0, Math.sin(c.t * 11)),
      k2 = c.calm ? 0 : Math.max(0, Math.sin(c.t * 11 + 1.7));
    return base({
      root: 'free',
      hip: P(60, 120),
      lean: -0.03,
      tilt: -0.12,
      ll: [0.16 - sw * 0.45, -0.3 - 0.4 * k],
      rl: [0.02 - sw * 0.45, -0.42 - 0.4 * k2],
      la: [1.05 - sw * 0.5, 0.75],
      ra: [1.3 - sw * 0.5, 0.55],
      face: c.mood?.joy > 0.62 ? 'happy' : 'surprise',
      wind: Math.min(1, 0.35 + Math.abs(sw) * 0.9),
      rotate: sw,
      plant: [],
    });
  });
  def('land', (c) => {
    const u = pulse(c.p);
    return base({
      ll: [0.1 + 0.55 * u, -0.03 - 1.15 * u],
      rl: [-0.09 + 0.45 * u, -0.04 - 1.0 * u],
      lean: 0.04 + 0.26 * u,
      la: [-0.1 + 0.6 * u, 0.24 + 0.4 * u],
      ra: [0.1 + 0.6 * u, 0.3 + 0.4 * u],
      face: u > 0.25 ? 'surprise' : 'neutral',
    });
  });
  const SIT_FLOOR = () =>
    base({
      root: 'free',
      hip: P(50, FLOOR - 5),
      lean: -0.38,
      tilt: 0.12,
      ll: [1.5, -0.25],
      rl: [1.38, -0.12],
      la: [-0.95, -0.1],
      ra: [-0.62, -0.3],
      face: 'dizzy',
      plant: [],
    });
  const CROUCH = () => base({ ll: [1.0, -2.0], rl: [0.9, -1.9], lean: 0.55, la: [0.7, 0.3], ra: [0.8, 0.3] });
  def('tumble', (c) => {
    const p = c.p,
      impact = base({ ll: [0.6, -1.2], rl: [0.5, -1.1], lean: 0.3, face: 'surprise' }),
      sit = SIT_FLOOR();
    if (p < 0.18) return blend(impact, sit, ease(p / 0.18), sit);
    if (p < 0.72) {
      const w = Math.sin(c.t * 7) * 0.22,
        s = resolve({ ...sit, tilt: 0.12 + w, headShift: w * 4 });
      s.particles = stars(joints(s).head, c.t);
      return s;
    }
    if (p < 0.86) return blend(sit, CROUCH(), ease((p - 0.72) / 0.14), { ...base(), face: 'dizzy' });
    return blend(CROUCH(), base(), ease((p - 0.86) / 0.14), base());
  });
  // reactions
  def('look', (c) => {
    const s = Math.sin(c.p * TAU);
    return base({ tilt: 0.06 + 0.12 * s, headShift: 2 * s, face: 'neutral', eyes: { x: s, y: 0 } });
  });
  def('wave', (c) =>
    base({
      ra: [2.6, 0.35 + 0.5 * Math.sin(c.t * 9)],
      la: [-0.2, 0.3],
      lean: -0.03,
      tilt: -0.1,
      face: 'happy',
    })
  );
  def('nod', (c) => base({ tilt: 0.05 + 0.2 * Math.max(0, Math.sin(c.p * TAU * 2)), face: 'happy' }));
  def('surprise', (c) =>
    base({
      lean: -0.12,
      tilt: -0.16,
      la: [1.9, 0.6],
      ra: [2.0, 0.5],
      air: 10 * pulse(clamp(c.p * 2)),
      face: 'surprise',
    })
  );
  def('laugh', (c) => {
    const s = Math.sin(c.t * 21);
    return base({
      lean: -0.06 + 0.04 * s,
      tilt: -0.18 + 0.06 * s,
      ra: { x: 72, y: 110 },
      la: [-0.3, 0.6],
      face: 'laugh',
      particles:
        c.p > 0.15 && c.p < 0.85
          ? [
              { kind: 'ha', x: 86, y: 38 + 3 * s, angle: -10 },
              { kind: 'ha', x: 93, y: 28 - 2 * s, angle: 8 },
            ]
          : [],
    });
  });
  def('shrug', (c) => {
    const u = windowed(c.p, 0, 0.25, 0.75, 1);
    return base({
      la: [mix(-0.1, 0.35, u), mix(0.24, 1.6, u)],
      ra: [mix(0.1, 0.5, u), mix(0.3, 1.55, u)],
      tilt: mix(0.06, -0.1, u),
      headLift: -2 * u,
      face: 'think',
    });
  });
  def('bow', (c) => {
    const u = windowed(c.p, 0.05, 0.35, 0.65, 0.95);
    return base({
      lean: mix(0.04, 0.75, u),
      tilt: mix(0.06, 0.2, u),
      ra: { x: mix(74, 70, u), y: mix(117, 112, u) },
      la: [mix(-0.1, -0.6, u), 0.5],
      ll: [0.1 - 0.05 * u, -0.03],
      rl: [-0.09 - 0.05 * u, -0.04],
      face: 'calm',
    });
  });
  def('annoyed', (c) => {
    const tap = Math.max(0, Math.sin(c.t * 12));
    return base({
      ra: { x: 54, y: 103 },
      la: { x: 70, y: 101 },
      lean: -0.05,
      tilt: -0.12,
      rl: [-0.06 + 0.1 * tap, -0.05 - 0.3 * tap],
      plant: ['leftFoot'],
      face: 'annoyed',
    });
  });
  def('dizzy', (c) => {
    const w = Math.sin(c.t * 7);
    const p = base({
      lean: 0.04 + 0.06 * w,
      tilt: 0.1 + 0.22 * w,
      headShift: 3 * w,
      la: [-0.5, 0.4],
      ra: [0.5, 0.4],
      face: 'dizzy',
    });
    p.particles = stars(headOf(p), c.t);
    return p;
  });
  def('yawn', (c) => {
    const u = windowed(c.p, 0.05, 0.4, 0.7, 0.95);
    return base({
      la: [mix(-0.1, 2.7, u), mix(0.24, 0.5, u)],
      ra: [mix(0.1, 2.8, u), mix(0.3, 0.45, u)],
      tilt: mix(0.06, -0.25, u),
      lean: mix(0.04, -0.06, u),
      face: u > 0.3 ? 'yawn' : 'sleepy',
    });
  });
  // work
  const seat = (o = {}) =>
    base({
      root: 'seat',
      hip: P(46, SEAT),
      seatY: SEAT,
      lean: 0.16,
      tilt: 0.2,
      ll: { x: 72, y: FLOOR, bend: 1 },
      rl: { x: 86, y: FLOOR, bend: 1 },
      plant: [],
      ...o,
    });
  def(
    'work',
    (c) => {
      const v = c.v % 3,
        beat = c.t % 9,
        think = v === 1 ? windowed(beat, 4, 4.6, 6.8, 7.4) : 0,
        look = windowed(beat, 7.6, 7.9, 8.5, 8.9),
        typing = 1 - think;
      const p = seat({
        fixture: 'desk',
        fx: { lid: 1 },
        face: look > 0.5 ? 'happy' : think > 0.5 ? 'think' : 'focus',
        tilt: mix(0.2, -0.05, look),
      });
      p.la = { x: 90, y: 125 + Math.sin(c.t * 13) * 1.2 * typing, bend: -1 };
      p.ra =
        v === 2
          ? { x: 110 + Math.sin(c.t * 2) * 3, y: 126 + Math.cos(c.t * 2) * 1, bend: -1 }
          : { x: 100, y: 125 + Math.sin(c.t * 13 + 1.4) * 1.2 * typing, bend: -1 };
      if (think) p.la = mixRaw({ la: p.la }, { la: { x: 72, y: 72, bend: -1 } }, think).la;
      return p;
    },
    {
      enter: (c) => {
        const p = C.work.perform({ ...c, t: 0 });
        p.fx = { lid: ease(clamp((c.p - 0.3) / 0.7)) };
        return mixRaw(
          seat({ la: [-0.1, 0.24], ra: [0.1, 0.3], fixture: 'desk', fx: p.fx, face: 'neutral' }),
          p,
          ease(clamp((c.p - 0.35) / 0.65))
        );
      },
      exit: (c) => {
        const p = C.work.perform({ ...c, t: 0 });
        const q = mixRaw(
          p,
          seat({ la: [-0.1, 0.3], ra: [0.1, 0.35], tilt: 0.1, face: 'neutral' }),
          ease(c.p / 0.4)
        );
        q.fixture = 'desk';
        q.fx = { lid: 1 - ease(c.p / 0.5) };
        return c.p < 0.5
          ? q
          : blend(q, base(), ease((c.p - 0.5) / 0.5), { ...base(), fixture: 'desk', fx: { lid: 0 } });
      },
    }
  );
  def('game', (c) => {
    const tense = windowed(c.t % 4, 1.3, 2.1, 2.9, 3.8),
      win = windowed(c.t % 6.5, 5.4, 5.7, 6.1, 6.45);
    const p = seat({
      fixture: 'desk',
      fx: { lid: 1 },
      lean: 0.2 + 0.1 * tense,
      tilt: 0.22 + 0.06 * tense,
      face: win > 0.4 ? 'laugh' : 'focus',
    });
    p.la = { x: 92, y: 125 + Math.sin(c.t * 17) * 1.4, bend: -1 };
    p.ra = { x: 101, y: 125 + Math.cos(c.t * 18) * 1.6, bend: -1 };
    if (win) {
      p.la = mixRaw({ la: p.la }, { la: { x: 58, y: 44, bend: -1 } }, win).la;
      p.ra = mixRaw({ ra: p.ra }, { ra: { x: 74, y: 40, bend: -1 } }, win).ra;
      p.lean = mix(p.lean, -0.05, win);
    }
    return p;
  });
  def('sketch', (c) => {
    const w = 1 - windowed(c.t % 3.4, 2.1, 2.35, 2.9, 3.3);
    return seat({
      fixture: 'sketch',
      fx: { progress: clamp(c.p) },
      la: { x: 96, y: 126, bend: -1 },
      ra: { x: 106 + Math.sin(c.t * 5) * 2.5 * w, y: 123 + Math.cos(c.t * 8) * 1.5 * w, bend: -1 },
      prop: 'pencil',
      propAngle: -20,
      face: 'focus',
      tilt: 0.28,
    });
  });
  def('note', (c) => {
    const w = 1 - windowed(c.t % 3.4, 2.1, 2.35, 2.9, 3.3);
    return base({
      la: { x: 66, y: 103 },
      ra: { x: 76 + Math.sin(c.t * 6) * 2 * w, y: 98 + Math.cos(c.t * 9) * 1.5 * w },
      prop: 'pencil',
      propAngle: 8,
      secondary: c.v === 11 ? 'menu' : c.v === 12 ? 'schematic' : 'notebook',
      tilt: 0.3,
      face: 'focus',
    });
  });
  def(
    'chart',
    (c) => {
      const prog = c.phase === 'perform' ? ease(clamp(c.p / 0.85)) : c.phase === 'finish' ? 1 : 0,
        tip = chartTip(prog),
        done = c.p > 0.88 && c.phase === 'perform';
      return base({
        hip: P(42, 117),
        fixture: 'chart',
        fx: { progress: prog },
        ra: done ? { x: 66, y: 92 } : { x: tip.x - 3, y: tip.y + 2 },
        la: done ? [-0.2, 0.4] : [-0.15, 0.35],
        prop: 'pencil',
        propAngle: -35,
        tilt: -0.04,
        lean: 0.03,
        face: done ? 'happy' : 'focus',
      });
    },
    {
      enter: (c) => {
        const p = C.chart.perform({ ...c, phase: 'prepare', p: 0 });
        return mixRaw(
          base({ hip: P(42, 117), fixture: 'chart', fx: { progress: 0 } }),
          p,
          ease(clamp((c.p - 0.3) / 0.7))
        );
      },
    }
  );
  def('photo', (c) => {
    const aim = windowed(c.p, 0, 0.15, 0.62, 0.75),
      flash = windowed(c.p, 0.44, 0.46, 0.5, 0.56),
      review = windowed(c.p, 0.68, 0.78, 0.95, 1);
    const p = base({
      ra: { x: mix(74, 80, aim), y: mix(117, 57, aim) },
      la: { x: mix(62, 73, aim), y: mix(119, 60, aim) },
      prop: 'camera',
      propAngle: 0,
      tilt: mix(0.06, -0.02, aim),
      face: review > 0.3 ? 'happy' : 'focus',
    });
    if (review) {
      p.ra = mixRaw({ ra: p.ra }, { ra: { x: 78, y: 98 } }, review).ra;
      p.la = mixRaw({ la: p.la }, { la: { x: 68, y: 100 } }, review).la;
      p.tilt = mix(p.tilt, 0.32, review);
    }
    if (flash > 0.05)
      p.particles = [{ kind: 'flash', x: 92, y: 56, angle: 0, scale: 0.6 + flash * 0.6, accent: true }];
    return p;
  });
  // rest
  const MUG = { table: P(92, 112), hover: P(88, 96), sip: P(90, 62) };
  def(
    'coffee',
    (c) => {
      const lift = ease(c.p / 0.35),
        sip = windowed(c.p, 0.35, 0.42, 0.58, 0.65),
        lower = ease((c.p - 0.65) / 0.35);
      const hand =
        c.p < 0.35 ? lerp(MUG.table, MUG.sip, lift) : c.p < 0.65 ? MUG.sip : lerp(MUG.sip, MUG.hover, lower);
      return base({
        fixture: 'coffee',
        fx: { cup: false },
        lean: 0.08,
        tilt: 0.06 - 0.1 * sip,
        ra: { ...hand },
        prop: 'mug',
        propAngle: 16 * sip + 8 * (c.p < 0.35 ? lift : c.p < 0.65 ? 1 : 1 - lower),
        face: sip > 0.3 ? 'calm' : 'neutral',
      });
    },
    {
      enter: (c) => {
        const reach = ease(clamp((c.p - 0.1) / 0.75));
        const p = base({
          fixture: 'coffee',
          fx: { cup: c.p < 0.88 },
          lean: mix(0.04, 0.2, reach),
          ra: lerp(P(74, 117), MUG.table, reach),
          face: 'neutral',
        });
        if (c.p >= 0.88) p.prop = 'mug';
        return p;
      },
      exit: (c) => {
        if (c.p < 0.4) {
          const u = ease(c.p / 0.4);
          return base({
            fixture: 'coffee',
            fx: { cup: false },
            lean: mix(0.08, 0.2, u),
            ra: lerp(MUG.hover, MUG.table, u),
            prop: 'mug',
          });
        }
        const u = ease((c.p - 0.45) / 0.55);
        return blend(
          base({ fixture: 'coffee', fx: { cup: true }, lean: 0.2, ra: { ...MUG.table } }),
          base({ fixture: 'coffee', fx: { cup: true } }),
          u,
          { ...base(), fixture: 'coffee', fx: { cup: true } }
        );
      },
    }
  );
  def('read', (c) => {
    const flip = windowed(c.p, 0.45, 0.52, 0.58, 0.65);
    return base({
      ra: { x: 82, y: 98 },
      la: { x: mix(60, 76, flip), y: mix(100, 92, flip) },
      prop: c.v === 11 ? 'menu' : c.v === 12 ? 'schematic' : 'book',
      propAngle: -6,
      tilt: 0.3,
      face: 'focus',
    });
  });
  def('stretch', (c) => {
    const u = windowed(c.p, 0, 0.3, 0.7, 1),
      v = c.v % 3;
    if (v === 0)
      return base({
        la: [mix(-0.1, 2.95, u), mix(0.24, 0.08, u)],
        ra: [mix(0.1, 3.05, u), mix(0.3, 0.05, u)],
        tilt: mix(0.06, -0.22, u),
        face: u > 0.5 ? 'calm' : 'neutral',
      });
    if (v === 1)
      return base({
        lean: mix(0.04, -0.28, u),
        la: [mix(-0.1, 2.9, u), 0.1],
        ra: [mix(0.1, 2.7, u), 0.25],
        tilt: mix(0.06, -0.1, u),
        face: 'calm',
      });
    return base({
      lean: mix(0.04, 0.95, u),
      tilt: mix(0.06, 0.3, u),
      la: { x: mix(62, 78, u), y: mix(119, 176, u) },
      ra: { x: mix(74, 84, u), y: mix(117, 178, u) },
      face: 'calm',
    });
  });
  def('sit', (c) => {
    const swing = c.v % 2 ? Math.sin(c.t * 1.6) : 0,
      look = Math.sin(c.t * 0.5) * 0.1;
    return seat({
      fixture: 'seat',
      lean: -0.04,
      tilt: 0.05 + look,
      la: { x: 70, y: 146 },
      ra: { x: 78, y: 145 },
      rl: { x: 86 + swing * 6, y: FLOOR - Math.max(0, swing) * 7, bend: 1 },
      face: 'neutral',
    });
  });
  def('sleep', (c) => {
    const b = Math.sin(c.t * 1.4);
    const p = seat({
      fixture: 'seat',
      lean: 0.3 + 0.03 * b,
      tilt: 0.55,
      la: { x: 72, y: 150 },
      ra: { x: 80, y: 150 },
      face: 'sleepy',
    });
    const h = headOf(p);
    p.particles = [0, 1, 2].map((i) => {
      const u = (c.t * 0.35 + i / 3) % 1;
      return {
        kind: 'z',
        x: h.x + 8 + u * 14,
        y: h.y - 10 - u * 26,
        angle: -12,
        scale: 0.6 + u * 0.7,
        opacity: 1 - u,
      };
    });
    return p;
  });
  def('phone', (c) => {
    const lol = windowed(c.p, 0.5, 0.56, 0.72, 0.8),
      s = Math.sin(c.t * 20) * lol;
    return base({
      ra: { x: 76, y: 96 + s },
      la: { x: 68, y: 104 },
      prop: 'phone',
      propAngle: -10,
      tilt: 0.36 - 0.2 * lol + 0.03 * s,
      face: lol > 0.4 ? 'laugh' : 'focus',
    });
  });
  def(
    'meditate',
    (c) => {
      const f = ease(c.t / 1.2) * Math.sin(c.t * 1.3);
      const hip = P(58, FLOOR - 14 - 6 * ease(c.t / 1.2) - 2 * f);
      return base({
        root: 'free',
        hip,
        lean: -0.02,
        tilt: 0.02,
        ll: [1.3, -2.55],
        rl: [1.42, -2.62],
        la: { x: hip.x + 26, y: hip.y + 2 },
        ra: { x: hip.x + 32, y: hip.y + 1 },
        plant: [],
        face: 'calm',
      });
    },
    {
      enter: (c) =>
        mixRaw(
          base(),
          base({
            root: 'free',
            hip: P(58, FLOOR - 14),
            ll: [1.3, -2.55],
            rl: [1.42, -2.62],
            la: { x: 84, y: 176 },
            ra: { x: 90, y: 175 },
            plant: [],
            face: 'calm',
          }),
          ease(c.p)
        ),
    }
  );
  // exercise
  const plankAt = (lean) => {
    const hip = P(-4 + 71 * Math.sin(lean), 0);
    return base({
      hip,
      lean,
      tilt: 0.35,
      ll: [-lean, 0],
      rl: [-lean + 0.02, 0],
      la: { x: 101, y: FLOOR },
      ra: { x: 105, y: FLOOR },
      plant: ['leftFoot', 'rightFoot'],
      face: 'focus',
      supportStage: 'plank',
    });
  };
  const pushCrouch = () =>
    base({
      hip: P(52, 117),
      ll: [1.15, -2.25],
      rl: [1.05, -2.15],
      lean: 0.75,
      tilt: 0.3,
      la: { x: 84, y: FLOOR },
      ra: { x: 90, y: FLOOR },
      face: 'focus',
      supportStage: 'crouch',
    });
  def(
    'pushups',
    (c) => {
      const n = clamp(Number(c.repeats) || 3, 2, 5),
        r = (c.p * n) % 1,
        down = r < 0.5 ? ease(r / 0.5) : 1 - ease((r - 0.5) / 0.5);
      const p = plankAt(mix(1.13, 1.3, down));
      p.supportStage = down > 0.5 ? 'down' : 'plank';
      return p;
    },
    {
      enter: (c) => {
        const s = keyed(c.p, [
          [0, base()],
          [0.4, pushCrouch()],
          [0.85, plankAt(1.13)],
          [1, plankAt(1.13)],
        ]);
        s.supportStage = c.p < 0.4 ? 'crouch' : 'plank';
        return s;
      },
      exit: (c) => {
        const s = keyed(c.p, [
          [0, plankAt(1.13)],
          [0.4, pushCrouch()],
          [1, base()],
        ]);
        s.supportStage = c.p < 0.4 ? 'gather' : 'stand';
        return s;
      },
    }
  );
  def('squat', (c) => {
    const n = clamp(Number(c.repeats) || 3, 2, 5),
      r = (c.p * n) % 1,
      a = r < 0.55 ? ease(r / 0.55) : 1 - ease((r - 0.55) / 0.45);
    return base({
      ll: [0.1 + 1.1 * a, -0.03 - 2.1 * a],
      rl: [-0.09 + 1.0 * a, -0.04 - 2.0 * a],
      lean: 0.04 + 0.55 * a,
      la: [1.5, 0.1],
      ra: [1.55, 0.1],
      face: a > 0.6 ? 'focus' : 'neutral',
    });
  });
  def('balance', (c) => {
    const s = Math.sin(c.t * 2.3) * ease(c.t / 0.4);
    return base({
      ll: [0.02, -0.02],
      rl: [1.25, -1.7],
      plant: ['leftFoot'],
      la: [-1.45 + 0.08 * s, 0.05],
      ra: [1.5 - 0.08 * s, 0.05],
      lean: -0.04 + 0.03 * s,
      tilt: 0.02,
      face: 'focus',
    });
  });
  // play
  def('controller', (c) => {
    const cheer = windowed(c.p, 0.72, 0.76, 0.8, 0.84),
      s = Math.sin(c.t * 14) * 0.8;
    const p = base({
      lean: 0.12,
      tilt: 0.08,
      ra: { x: 80, y: 104 + s },
      la: { x: 72, y: 105 - s },
      prop: 'gamepad',
      propAngle: Math.sin(c.t * 1.2) * 4,
      face: cheer > 0.3 ? 'laugh' : 'focus',
    });
    if (cheer) {
      p.ra = mixRaw({ ra: p.ra }, { ra: { x: 76, y: 44 } }, cheer).ra;
      p.la = mixRaw({ la: p.la }, { la: { x: 66, y: 46 } }, cheer).la;
      p.lean = mix(0.12, -0.05, cheer);
    }
    return p;
  });
  def('sword', (c) => {
    const cy = (c.p * 2) % 1,
      l =
        cy < 0.22
          ? 0
          : cy < 0.34
            ? ease((cy - 0.22) / 0.12)
            : cy < 0.47
              ? 1
              : cy < 0.76
                ? 1 - ease((cy - 0.47) / 0.29)
                : 0;
    return base({
      hip: P(mix(54, 62, l), 117),
      ll: [mix(-0.32, -0.45, l), -0.04],
      rl: [mix(0.35, 0.65, l), mix(-0.2, -0.55, l)],
      lean: mix(0.02, 0.22, l),
      tilt: 0.02,
      ra: { x: mix(92, 118, l), y: mix(86, 84, l) },
      la: [mix(-1.4, -1.7, l), mix(1.6, 1.2, l)],
      prop: 'sword',
      propAngle: mix(-24, -4, l),
      face: l > 0.5 ? 'focus' : 'neutral',
    });
  });
  def('celebrate', (c) =>
    base({
      air: 16 * Math.abs(Math.sin(c.p * TAU)),
      la: [2.8, 0.2],
      ra: [2.7, 0.3],
      tilt: -0.15,
      face: 'laugh',
    })
  );
  def('dance', (c) => {
    const n = clamp(Number(c.repeats) || 3, 2, 5),
      b = c.p * n * TAU,
      s = Math.sin(b),
      q = Math.cos(b);
    const p = base({
      hip: P(58 + 4 * s, 117),
      lean: 0.06 * s,
      tilt: -0.05 + 0.08 * q,
      la: [0.4 + 1.7 * Math.max(0, s), 0.6 + 0.6 * Math.max(0, -s)],
      ra: [0.4 + 1.7 * Math.max(0, -s), 0.6 + 0.6 * Math.max(0, s)],
      ll: [0.1 + 0.25 * Math.max(0, s), -0.03 - 0.6 * Math.max(0, s)],
      rl: [-0.09 + 0.25 * Math.max(0, -s), -0.04 - 0.6 * Math.max(0, -s)],
      face: 'happy',
    });
    p.particles = [0, 1].map((i) => {
      const u = (c.p * 2 + i * 0.5) % 1;
      return {
        kind: 'note',
        x: 84 + i * 10 + u * 8,
        y: 50 - u * 30,
        angle: 10,
        opacity: 1 - u,
        accent: i === 0,
      };
    });
    return p;
  });
  def('kick', (c) => {
    const wind = windowed(c.p, 0.1, 0.35, 0.4, 0.42),
      strike = windowed(c.p, 0.4, 0.48, 0.6, 0.8),
      hit = c.p >= 0.46;
    const p = base({
      rl: [-0.09 - 0.6 * wind + 1.2 * strike, -0.04 - 0.9 * wind - 0.2 * strike],
      ll: [0.1, -0.03],
      plant: ['leftFoot'],
      la: [-0.6 * strike + 0.3 * wind, 0.4],
      ra: [0.6 * strike - 0.3 * wind, 0.4],
      lean: -0.08 * strike + 0.05 * wind,
      tilt: 0.2 - 0.25 * strike,
      face: hit ? 'happy' : 'focus',
    });
    const u = clamp((c.p - 0.46) / 0.5);
    p.particles = [
      {
        kind: 'paperball',
        x: hit ? mix(84, 190, u) : 84,
        y: hit ? FLOOR - 4 - Math.sin(u * Math.PI) * 60 : FLOOR - 4,
        angle: u * 540,
      },
    ];
    if (c.p > 0.97) p.particles = [];
    return p;
  });
  // creative
  def('pen', (c) =>
    base({
      ra: { x: 82, y: 88 },
      la: [-0.1, 0.3],
      prop: 'pencil',
      propAngle: c.p * 720,
      tilt: -0.05,
      face: 'think',
    })
  );
  def('plane', (c) => {
    const p = base({
      la: { x: 70, y: 98 },
      ra: { x: 84, y: 95 },
      prop: 'paper',
      propAngle: 6,
      tilt: 0.2,
      face: 'focus',
    });
    if (c.p < 0.38) {
      const f = 1 - ease((c.p - 0.29) / 0.09);
      p.ra.x += Math.sin(c.p * 40) * 3 * f;
      p.la.y += Math.sin(c.p * 31) * 2 * f;
    } else if (c.p < 0.55) {
      const t = ease((c.p - 0.38) / 0.17);
      p.prop = 'plane';
      p.ra = { x: mix(84, 70, t), y: mix(95, 52, t) };
      p.la = [-0.3, 0.4];
      p.propAngle = mix(6, -20, t);
      p.tilt = mix(0.2, -0.1, t);
    } else if (c.p < 0.64) {
      const t = ease((c.p - 0.55) / 0.09);
      p.prop = 'plane';
      p.propAngle = -20;
      p.ra = { x: mix(70, 104, t), y: mix(52, 72, t) };
      p.la = [-0.3, 0.4];
      p.tilt = -0.1;
    } else {
      const t = ease((c.p - 0.64) / 0.36);
      p.prop = null;
      p.ra = { x: 104, y: 74 };
      p.la = [-0.3, 0.4];
      p.tilt = -0.12;
      p.face = 'happy';
      p.particles = [
        {
          kind: 'plane',
          x: mix(108, 178, t),
          y: mix(72, 118, t) - Math.sin(t * Math.PI) * 28,
          angle: mix(-14, 26, t),
        },
      ];
    }
    return p;
  });
  def('crumple', (c) => {
    const p = base({
      la: { x: 72, y: 98 },
      ra: { x: 82, y: 97 },
      prop: c.p < 0.25 ? 'paper' : 'crumpled',
      propAngle: 0,
      tilt: 0.3,
      face: c.p < 0.45 ? 'annoyed' : 'neutral',
    });
    if (c.p < 0.45) p.ra.x -= Math.sin(c.p * 37) * 2;
    else if (c.p < 0.62) {
      const t = ease((c.p - 0.45) / 0.17);
      p.ra = { x: mix(82, 60, t), y: mix(97, 64, t) };
      p.la = [-0.2, 0.4];
    } else {
      const t = ease((c.p - 0.62) / 0.38);
      p.prop = null;
      p.ra = { x: mix(60, 30, ease(t * 3)), y: mix(64, 70, ease(t * 3)) };
      p.la = [-0.2, 0.4];
      p.particles =
        t < 1
          ? [
              {
                kind: 'paperball',
                x: mix(44, -30, t),
                y: mix(60, 150, t) - Math.sin(t * Math.PI) * 40,
                angle: t * 400,
              },
            ]
          : [];
      p.face = 'happy';
    }
    return p;
  });
  def('juggle', (c) => {
    const ph = c.p * (Number(c.repeats) || 4) * TAU,
      lift = Math.cos(ph) * 3;
    return base({
      la: { x: 40, y: 98 + lift },
      ra: { x: 84, y: 98 - lift },
      tilt: -0.16,
      face: 'focus',
      particles: [0, 1, 2].map((i) => {
        const t = (ph + (i * TAU) / 3) % TAU;
        return {
          kind: 'ball',
          x: 62 + Math.cos(t) * 24,
          y: 94 - Math.max(0, Math.sin(t)) * 70,
          angle: 0,
          accent: i === 1,
        };
      }),
    });
  });
  def(
    'paint',
    (c) => {
      const prog = c.phase === 'perform' ? clamp(c.p / 0.8) : c.phase === 'finish' ? 1 : 0,
        tip = strokeTip(prog),
        admire = windowed(c.p, 0.82, 0.88, 0.97, 1);
      const p = base({
        hip: P(mix(46, 40, admire), 117),
        fixture: 'paint',
        fx: { progress: prog },
        ra: admire > 0.3 ? { x: 70, y: 104 } : { x: tip.x - 4, y: tip.y + 3 },
        la: { x: 46, y: 104 },
        prop: 'brush',
        propAngle: -40,
        secondary: 'palette',
        tilt: mix(0.02, -0.06, admire),
        face: admire > 0.3 ? 'happy' : 'focus',
      });
      return p;
    },
    {
      enter: (c) =>
        mixRaw(
          base({ hip: P(46, 117), fixture: 'paint', fx: { progress: 0 } }),
          { ...C.paint.perform({ ...c, phase: 'prepare', p: 0 }), fx: { progress: 0 } },
          ease(clamp((c.p - 0.25) / 0.75))
        ),
    }
  );
  // explore
  def('inspect', (c) => {
    const lean = windowed(c.p, 0, 0.2, 0.8, 1);
    const held = c.held;
    if (held)
      return base({
        ra: { x: 84, y: 82 },
        la: { x: 66, y: 110 },
        prop: held,
        propAngle: held === 'wrench' ? -18 : -6,
        tilt: 0.24,
        lean: 0.06,
        face: 'think',
      });
    return base({
      lean: 0.04 + 0.12 * lean,
      tilt: 0.06 + 0.18 * lean,
      ra: { x: 70, y: 76 },
      la: { x: 66, y: 108 },
      face: 'think',
    });
  });
  def('measure', (c) => {
    const sweep = Math.sin(c.p * TAU),
      ang = ((-5 + sweep * 4) * Math.PI) / 180,
      r = P(102 + sweep * 2, 100 - Math.sin(c.p * Math.PI) ** 2 * 5);
    return base({
      lean: 0.08,
      tilt: 0.3,
      ra: { ...r },
      la: { x: r.x - Math.cos(ang) * 41, y: r.y - Math.sin(ang) * 41 },
      prop: 'ruler',
      propAngle: -5 + sweep * 4,
      face: 'focus',
    });
  });
  def(
    'peek',
    (c) => {
      const reveal =
        c.phase === 'prepare'
          ? ease(clamp((c.p - 0.28) / 0.72))
          : c.phase === 'finish'
            ? 1 - ease(clamp(c.p / 0.72))
            : 1;
      const greet = c.phase === 'perform' ? windowed(c.p, 0.42, 0.54, 0.68, 0.82) : 0;
      const p = base({
        hip: P(mix(34, 41, reveal), 117),
        lean: mix(-0.12, 0.46, reveal),
        tilt: mix(-0.12, 0.22, reveal),
        ll: [0.25, -0.03],
        rl: [-0.06, -0.04],
        ra: { x: 62, y: 85 },
        la: greet ? { x: 68 + Math.sin(c.t * 30) * 3, y: mix(110, 60, greet) } : { x: 30, y: 116 },
        grip: true,
        face: greet > 0.3 ? 'happy' : 'neutral',
        contacts: ['rightHand'],
      });
      if (c.phase === 'prepare' && c.p < 0.28) {
        const q = blend(base(), p, ease(c.p / 0.28), p);
        q.grip = false;
        return q;
      }
      if (c.phase === 'finish' && c.p > 0.72) {
        const q = blend(p, base(), ease((c.p - 0.72) / 0.28), p);
        q.grip = false;
        return q;
      }
      return p;
    },
    { custom: ['prepare', 'perform', 'finish'] }
  );
  def(
    'fetch',
    (c) => {
      const reach = c.phase === 'prepare' ? 1 : c.phase === 'perform' ? 1 - ease((c.p - 0.25) / 0.37) : 0;
      const p = base({
        lean: mix(0.09, 0.4, reach),
        tilt: 0.13,
        ra: lerp(P(86, 98), P(104, 124), reach),
        la: { x: 44, y: 112 },
        prop: c.phase === 'prepare' ? null : 'flower',
        face: 'focus',
      });
      if (c.traveling) {
        const w = walkPose(c);
        p.ll = w.ll;
        p.rl = w.rl;
        p.la = w.la;
        p.lean = w.lean;
      }
      return p;
    },
    { custom: ['prepare', 'perform'] }
  );
  def(
    'carryFlower',
    (c) => {
      const p = base({
        lean: 0.09,
        tilt: 0.13,
        ra: { x: 86, y: 96 },
        la: [-0.2, 0.3],
        prop: 'flower',
        face: 'happy',
      });
      if (c.traveling) {
        const w = walkPose(c);
        p.ll = w.ll;
        p.rl = w.rl;
        p.la = w.la;
      }
      return p;
    },
    {
      exit: (c) => {
        const kneel = base({
          hip: P(56, 117),
          ll: [1.1, -2.0],
          rl: [0.4, -1.6],
          lean: 0.8,
          tilt: 0.4,
          ra: { x: 105, y: 176 },
          la: { x: 70, y: 150 },
          prop: 'flower',
          face: 'happy',
        });
        const carry = resolve(C.carryFlower.perform({ ...c, traveling: false }));
        let p;
        if (c.p < 0.55) p = blend(carry, kneel, ease(c.p / 0.55), kneel);
        else {
          p = blend(kneel, base(), ease((c.p - 0.6) / 0.4), base());
        }
        p.fixture = 'flower';
        p.fx = { planted: c.p >= 0.55 };
        p.prop = c.p < 0.55 ? 'flower' : null;
        return p;
      },
    }
  );
  def('fix', (c) => {
    const turn = Math.sin(c.t * 5);
    return base({
      hip: P(52, 117),
      ll: [0.5, -0.9],
      rl: [0.2, -0.6],
      lean: 0.5,
      tilt: 0.25,
      ra: { x: 98 + turn * 3, y: 128 + Math.cos(c.t * 5) * 3 },
      la: { x: 96, y: 136 },
      prop: 'wrench',
      propAngle: -30 + turn * 25,
      face: 'focus',
    });
  });

  function computePose(input, from) {
    const action = actions.includes(input.action) ? input.action : 'idle',
      phase = input.phase || 'perform',
      p = clamp(Number(input.progress) || 0);
    const ctx = {
      ...input,
      action,
      phase,
      p,
      t: Math.max(0, Number(input.elapsed) || 0) / 1000,
      v: input.variant | 0,
    };
    const clip = C[action],
      perf = (c) => resolve(clip.perform(c));
    let pose;
    if (clip.custom?.includes(phase) || phase === 'perform') pose = resolve(clip.perform(ctx));
    else if (phase === 'prepare') {
      if (clip.enter) {
        pose = resolve(clip.enter(ctx));
        if (from && p < 0.25) pose = blend(from, pose, ease(p / 0.25), pose);
      } else {
        const target = perf({ ...ctx, phase: 'perform', p: 0, t: 0 });
        pose = blend(from || base(), target, ease(p), target);
      }
    } else {
      if (clip.exit && !input.interrupted) {
        pose = resolve(clip.exit(ctx));
        if (from && p < 0.2) pose = blend(from, pose, ease(p / 0.2), pose);
      } else {
        const start = from || perf({ ...ctx, phase: 'perform', p: 1, t: 0 }),
          meta = p < 0.82 ? { ...start } : base();
        pose = blend(start, base(), ease(p), meta);
        if (p >= 0.82) {
          pose.prop = null;
          pose.secondary = null;
        }
        if (start.fixture && p < 0.98) {
          pose.fixture = start.fixture;
          pose.fx = start.fx;
        }
      }
    }
    pose.action = action;
    pose.phase = phase;
    pose.progress = p;
    if (phase === 'finish' && p >= 1 && !input.held && action !== 'carryFlower') {
      pose.prop = null;
      pose.secondary = null;
      pose.particles = [];
    }
    return pose;
  }

  // ---------- drawing ----------
  const PROPS = {
    mug: { d: 'M-18-6Q-12-7-6-6L-6 7Q-12 9-18 7Z M-6-3C3-5 4 5-6 4' },
    sword: { d: 'M-7 0H5 M3-7v14 M5-2 61-2 67 0 61 2H5' },
    pencil: { d: 'M-8 9 12-15 M10-16l3 2 M-8 9l-2 4 4-2' },
    notebook: { d: 'M-24-26 3-29 6 8-22 11Z M-20-20l17-2m-17 8 19-2m-18 8 13-1' },
    gamepad: {
      d: 'M-22-4q2-11 10-8l12 1q8-2 10 7l4 13q0 6-6 3L1 6h-12l-7 6q-7 2-7-4Z M-16-3h8m-4-4v8',
      a: 'M1-4h1m4 4h1',
    },
    paper: { d: 'M-17-21 11-18 8 16-20 12Z M-12-13l17 2m-17 7 15 1m-16 6 11 1' },
    flower: {
      d: 'M0 12Q-3-2 0-27 M-1 2q-12-10-12-3 7 7 12 6',
      a: 'M0-24q-10-2-7-9-7-8 2-10 1-10 8-3 9-5 10 3 9 7 0 10 0 9-8 5Z',
    },
    ruler: { d: 'M-42-3H1V4H-42Z M-36-3v4m6-4v2m6-2v4m6-4v2m6-2v4m6-4v2' },
    wrench: { d: 'M-2 21 1-9q-10-6-4-16l3 9 7-2 1-9q9 8 2 16L7 22Z' },
    menu: { d: 'M-20-24 8-22 8 17-20 15Z M-15-17h17m-17 7h10m-10 7h17m-17 7h12' },
    schematic: { d: 'M-25-22 13-22 13 16-25 16Z M-20-16h14v12h-14Z M0-16h8v26h-8Z M-20 3h14v7h-14Z' },
    chart: { d: 'M-16-14h28v22h-28Z M-13 4h22', a: 'M-12 2l7-6 5 3 8-9' },
    book: {
      d: 'M-30-21Q-20-24-12-19Q-3-24 6-21L5 12Q-4 8-12 13Q-21 8-30 12Z M-12-19v32 M-25-14l8 1m-8 6h8m10-6 7-1m-7 7 7-1',
    },
    plane: { d: 'M-18 3 20-8 5 10 0 3Z M0 3 20-8 M0 3l1 8 4-1' },
    crumpled: { d: 'M-10-6-3-11 5-8 11-2 7 7-2 11-11 4Z M-10-6-1 1 5-8 M-1 1l8 6M-1 1-2 11' },
    camera: { d: 'M-12-7h20v13h-20Z M-7-7l2-3h6l2 3 M-2-.5a4 4 0 1 0 .1 0', a: 'M5-4h2' },
    phone: { d: 'M-5-10h10v19h-10Z M-2 7h4' },
    brush: { d: 'M0 0 15-15', a: 'M15-15l4-2-2 4Z' },
    palette: { d: 'M-12-1q0-9 12-9t12 7q0 4-6 4t-5 4q-13 3-13-6Z', a: 'M-6-5h1m5-2h1m5 3h1' },
    balls: { d: 'M-6 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0' },
    ball: { d: 'M-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0' },
    paperball: { d: 'M-6-3-2-7 4-5 6 0 3 5-2 6-6 2Z M-6-3 0 0 4-5 M0 0l3 5' },
    star: { d: 'M0-4 1.1-1.3 4-1.2 1.8.6 2.5 3.5 0 1.9-2.5 3.5-1.8.6-4-1.2-1.1-1.3Z' },
    z: { d: 'M-3.5-3.5h7l-7 7h7' },
    note: { d: 'M-3 4a2.4 2 0 1 0 .1 0 M-.7 4V-7l6-2v8' },
    ha: { d: 'M-5-3v6 M-1-3v6 M-5 0h4 M2 3l2-6 2 6 M3 1h2' },
    flash: { d: 'M-7 0h-5 M7 0h5 M0-7v-5 M0 7v5 M-5-5l-3-3 M5-5l3-3 M-5 5l-3 3 M5 5l3 3' },
  };
  function element(tag, attributes = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
    if (parent) parent.append(e);
    return e;
  }
  function svg(parent, kind) {
    const e = element(
      'svg',
      { xmlns: NS, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', class: `resident-svg resident-${kind}` },
      parent
    );
    Object.assign(e.style, {
      width: '100%',
      height: '100%',
      overflow: 'visible',
      display: 'block',
      pointerEvents: 'none',
    });
    return e;
  }
  function stroke(parent, cls = '', extra = {}) {
    const e = element(
      'path',
      {
        d: '',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.9,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        ...(cls ? { class: cls } : {}),
        ...extra,
      },
      parent
    );
    e.style.pointerEvents = 'none';
    if (/resident-accent/.test(cls)) e.style.stroke = ACCENT;
    if (/resident-back/.test(cls)) e.setAttribute('opacity', '.58');
    return e;
  }
  const jit = (i, k) => {
    const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  };
  function bowPoint(a, b, i, k) {
    const m = P((a.x + b.x) / 2, (a.y + b.y) / 2),
      dx = b.x - a.x,
      dy = b.y - a.y,
      l = Math.hypot(dx, dy) || 1,
      o = 1 + jit(i, k) * 1.1;
    return P(m.x - (dy / l) * o, m.y + (dx / l) * o);
  }
  function limb(a, b, c, i, k) {
    const m1 = bowPoint(a, b, i, k),
      m2 = bowPoint(b, c, i + 1, k);
    return `M${ps(a)}Q${ps(m1)} ${ps(b)}Q${ps(m2)} ${ps(c)}`;
  }
  function headPath(k) {
    const w = (i) => r3(jit(i, k) * 0.8);
    return `M-1-15C-11.5-15.4-13.2-6-12.6 1.5C${-11.8 + +w(1)} 9.6-7 14.6-.6 14.4C7 14.2 12.6 7.8 12.4-.5C${12.2 + +w(2)} -8.6 8-15.2-1-15Z`;
  }
  const E1 = P(1.8, -1.8),
    E2 = P(8, -1.8);
  function faceMarkup(expr, eyes) {
    const ex = clamp(eyes?.x || 0, -1, 1) * 1.1,
      ey = clamp(eyes?.y || 0, -1, 1) * 0.9,
      dot = (q, r = 1.3) =>
        `<circle class="resident-pupil" cx="${r3(q.x + ex)}" cy="${r3(q.y + ey)}" r="${r}" fill="currentColor" stroke="none"/>`;
    const line = (d, cls = '') =>
      `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''}/>`;
    const arcs = (dy = 0) =>
      line(`M${E1.x - 2} ${E1.y + 0.9 + dy}q2-2.8 4 0 M${E2.x - 2} ${E2.y + 0.9 + dy}q2-2.8 4 0`);
    switch (expr) {
      case 'happy':
        return { eyes: arcs(), extra: line(`M${E1.x + 1.6} ${E1.y + 6}q2.8 2.4 5.6 0`), blink: false };
      case 'laugh':
        return {
          eyes: arcs(),
          extra: `<path d="M${E1.x + 1} ${E1.y + 5.2}h6.4q-.4 4.6-3.2 4.6t-3.2-4.6Z" fill="currentColor" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/>`,
          blink: false,
        };
      case 'surprise':
        return {
          eyes: line(`M${E1.x + 1.8} ${E1.y}a1.8 1.8 0 1 0-.01 0 M${E2.x + 1.8} ${E2.y}a1.8 1.8 0 1 0-.01 0`),
          extra: line(`M${(E1.x + E2.x) / 2 + 1.4} ${E1.y + 6.6}a1.4 1.6 0 1 0-.01 0`),
          blink: false,
        };
      case 'focus':
        return {
          eyes: dot(P(E1.x, E1.y + 0.8)) + dot(P(E2.x, E2.y + 0.8)),
          extra: line(`M${E1.x - 2} ${E1.y - 3}l3.8 1 M${E2.x - 2} ${E2.y - 2}l3.8-1`),
          blink: true,
        };
      case 'think':
        return {
          eyes: dot(P(E1.x, E1.y - 0.4)) + dot(P(E2.x, E2.y - 0.4)),
          extra: line(`M${E1.x - 2} ${E1.y - 3.6}q2-1.6 4 0 M${E1.x + 2.6} ${E1.y + 6}h3.6`),
          blink: true,
        };
      case 'sleepy':
        return {
          eyes: line(`M${E1.x - 2} ${E1.y + 0.6}q2 1.4 4 0 M${E2.x - 2} ${E2.y + 0.6}q2 1.4 4 0`),
          extra: '',
          blink: false,
        };
      case 'calm':
        return {
          eyes: line(`M${E1.x - 2} ${E1.y + 0.4}q2 1.6 4 0 M${E2.x - 2} ${E2.y + 0.4}q2 1.6 4 0`),
          extra: line(`M${E1.x + 2} ${E1.y + 6}q2 1.4 4 0`),
          blink: false,
        };
      case 'yawn':
        return {
          eyes: line(`M${E1.x - 2} ${E1.y + 0.6}q2 1.4 4 0 M${E2.x - 2} ${E2.y + 0.6}q2 1.4 4 0`),
          extra: line(`M${(E1.x + E2.x) / 2 + 2.4} ${E1.y + 7.2}a2.4 3 0 1 0-.01 0`),
          blink: false,
        };
      case 'annoyed':
        return {
          eyes: line(`M${E1.x - 1.8} ${E1.y + 0.4}h3.6 M${E2.x - 1.8} ${E2.y + 0.4}h3.6`),
          extra: line(
            `M${E1.x - 2} ${E1.y - 3.4}l4 1.6 M${E2.x + 2} ${E2.y - 3.4}l-4 1.6 M${E1.x + 2} ${E1.y + 6.4}h4.4`
          ),
          blink: false,
        };
      case 'dizzy':
        return {
          eyes: line(
            `M${E1.x - 1.6} ${E1.y - 1.6}l3.2 3.2m0-3.2-3.2 3.2 M${E2.x - 1.6} ${E2.y - 1.6}l3.2 3.2m0-3.2-3.2 3.2`
          ),
          extra: line(`M${E1.x + 1.2} ${E1.y + 6.4}q1.3-1.2 2.6 0t2.6 0`),
          blink: false,
        };
      default:
        return { eyes: dot(E1) + dot(E2), extra: '', blink: true };
    }
  }
  function moodFace(face, mood) {
    if (face !== 'neutral' || !mood) return face;
    if (mood.irritation > 0.55) return 'annoyed';
    if (mood.energy < 0.22) return 'sleepy';
    if (mood.joy > 0.72) return 'happy';
    return face;
  }
  function scarfGeometry(j, wind, t, rotate, k) {
    const n = lerp(j.shoulder, j.neck, 0.45),
      w = clamp(wind || 0),
      sw = rotate || 0,
      tails = [];
    for (const [i, len, o] of [
      [0, 17, 0],
      [1, 13, 1.4],
    ]) {
      const a = -0.55 - 1.0 * w - sw + Math.sin(t * (7 + 6 * w) + o) * 0.18 * (0.25 + w),
        root = P(n.x - 2.4, n.y + 1.4);
      const end = add(root, dirv(a, len));
      const mid = add(
        lerp(root, end, 0.5),
        P(Math.cos(a) * 2.4 * Math.sin(t * 9 + o + i) * (0.3 + w) + jit(i + 30, k) * 0.6, 0)
      );
      tails.push({ root, mid, end });
    }
    return { neck: n, tails };
  }

  function create(host, { fixtureHost } = {}) {
    if (!host) throw new TypeError('A character host is required.');
    const drawing = svg(host, 'figure');
    drawing.style.color = 'var(--resident-pencil, #e9e4d6)';
    const facingGroup = element('g', { class: 'resident-facing' }, drawing),
      body = element('g', { class: 'resident-body' }, facingGroup),
      grip = element('g', { class: 'resident-grip' }, facingGroup);
    const paths = {};
    paths.scarfTails = stroke(body, 'resident-scarf resident-accent');
    for (const k of ['backArm', 'backLeg']) paths[k] = stroke(body, 'resident-back');
    for (const k of ['torso', 'frontLeg', 'feet']) paths[k] = stroke(body);
    paths.scarfBand = stroke(body, 'resident-scarf-band resident-accent');
    const headGroup = element('g', { class: 'resident-head' }, body);
    paths.head = stroke(headGroup);
    const faceGroup = element('g', { class: 'resident-face' }, headGroup),
      eyes = element('g', { class: 'resident-eyes' }, faceGroup),
      faceExtra = element('g', { class: 'resident-face-extra' }, faceGroup);
    paths.frontArm = stroke(body);
    paths.hands = stroke(body);
    const prop = stroke(body, 'resident-prop'),
      propAccent = stroke(body, 'resident-accent resident-prop-accent'),
      secondary = stroke(body, 'resident-prop'),
      secondaryAccent = stroke(body, 'resident-accent resident-prop-accent');
    const particles = element('g', { class: 'resident-particles' }, body),
      particlePaths = Array.from({ length: 6 }, () => stroke(particles));
    const hits = element('g', { class: 'resident-hits' }, body),
      hit = stroke(hits, 'resident-hit', {
        stroke: 'transparent',
        'stroke-width': 16,
        'data-resident-hit': 'body',
      });
    const headHit = stroke(hits, 'resident-hit', {
      stroke: 'transparent',
      'stroke-width': 14,
      'data-resident-hit': 'head',
    });
    for (const h of [hit, headHit]) {
      h.style.pointerEvents = 'stroke';
      h.style.touchAction = 'none';
    }
    const gripPath = stroke(grip),
      debug = element('g', { class: 'resident-debug' }, facingGroup);
    const fixtureSvg = fixtureHost ? svg(fixtureHost, 'fixtures') : null,
      fixtures = fixtureSvg ? element('g', { class: 'resident-fixtures' }, fixtureSvg) : null;
    if (fixtureSvg) {
      fixtureSvg.style.color = 'var(--resident-pencil, #e9e4d6)';
      fixtureSvg.style.opacity = '.78';
    }
    let fxBase = null,
      fxAccent = null,
      fxProp = null,
      fixtureKind = null,
      fixtureOwner = null,
      fixtureFacing = 1,
      fixtureState = [];
    let current = null,
      lastInput = null,
      lastPose = null,
      lastAction = null,
      phaseFrom = null,
      phaseKey = '',
      settle = null,
      lastFace = '';
    function clearFixtures() {
      if (fixtures) fixtures.replaceChildren();
      fxBase = fxAccent = fxProp = null;
      fixtureKind = null;
      fixtureOwner = null;
      fixtureState = [];
    }
    function fixture(p, input) {
      if (!fixtures || ['lift', 'land', 'tumble'].includes(input.action)) return;
      if (!p.fixture) {
        if (
          ['idle', 'look', 'nod', 'wave', 'laugh', 'bow', 'shrug', 'yawn', 'surprise'].includes(
            input.action
          ) &&
          ['coffee', 'flower', 'chart', 'paint'].includes(fixtureKind)
        )
          return;
        clearFixtures();
        return;
      }
      if (fixtureKind !== p.fixture) {
        clearFixtures();
        fixtureKind = p.fixture;
        fxBase = stroke(fixtures, '', { 'data-resident-fixture': p.fixture });
        fxAccent = stroke(fixtures, 'resident-accent');
        fxProp = stroke(fixtures);
      }
      fixtureOwner = input.token ?? input.sceneId ?? fixtureOwner;
      fixtureFacing = input.facing === -1 ? -1 : 1;
      fixtures.setAttribute('transform', fixtureFacing === -1 ? 'translate(120 0) scale(-1 1)' : '');
      let d = '',
        a = '';
      const fx = p.fx || {};
      fixtureState = [];
      const chair = 'M28 151Q45 149 62 151 M31 152 27 188 M59 152 63 188 M30 151 27 113',
        desk = 'M76 128H148 M80 129 79 188 M144 129 147 188';
      if (p.fixture === 'desk') {
        const lid = clamp(fx.lid ?? 1);
        d = `${chair} ${desk} M84 127H117 L${r3(117 + 5 * lid)} ${r3(127 - 26 * lid)} M${r3(117 + 5 * lid)} ${r3(127 - 26 * lid)}l-2 -1`;
        fixtureState = [
          { kind: 'chair', anchor: P(46, 151) },
          { kind: 'desk', anchor: P(112, 128) },
          { kind: 'laptop', anchor: P(100, 127) },
        ];
      } else if (p.fixture === 'sketch') {
        d = `${chair} ${desk} M88 127 96 121 126 122 120 127`;
        a =
          clamp(fx.progress || 0) > 0.05
            ? `M100 124q${r3(6 * clamp(fx.progress * 2))} -2 ${r3(12 * clamp(fx.progress))} 0`
            : '';
        fixtureState = [
          { kind: 'chair', anchor: P(46, 151) },
          { kind: 'desk', anchor: P(112, 128) },
        ];
      } else if (p.fixture === 'seat') {
        d = 'M30 151Q46 149 62 151 M33 152 30 188 M59 152 62 188';
        fixtureState = [{ kind: 'seat', anchor: P(46, 151) }];
      } else if (p.fixture === 'coffee') {
        d = 'M66 120H106 M70 121 67 188 M102 121 105 188';
        fixtureState = [{ kind: 'table', anchor: P(86, 120) }];
        if (fx.cup) fixtureState.push({ kind: 'mug', anchor: { ...MUG.table } });
      } else if (p.fixture === 'flower') {
        if (fx.planted) {
          d = 'M105 188Q102 174 105 161 M104 178q-12-10-12-3 7 7 12 6';
          a = 'M105 164q-10-2-7-9-7-8 2-10 1-10 8-3 9-5 10 3 9 7 0 10 0 9-8 5Z';
          fixtureState = [{ kind: 'flower', anchor: P(105, 188) }];
        }
      } else if (p.fixture === 'chart') {
        d =
          'M68 56H120V98H68Z M80 98 74 188 M108 98 114 188 M74 91H115 M74 91V61 M80 91v-6 M88 91v-10 M96 91v-5 M104 91v-13';
        const prog = clamp(fx.progress || 0),
          n = prog * (CHART.length - 1);
        let pts = [];
        for (let i = 0; i <= Math.floor(n) && i < CHART.length; i++)
          pts.push(P(74 + CHART[i][0] * 40, 91 - CHART[i][1] * 28));
        if (n < CHART.length - 1 && prog > 0) pts.push(chartTip(prog));
        a = pts.length > 1 ? 'M' + pts.map(ps).join('L') : '';
        if (prog >= 1) a += ` M115.6 65.8a1.8 1.8 0 1 0-.01 0`;
        fixtureState = [{ kind: 'chart', anchor: P(94, 98), progress: prog }];
      } else if (p.fixture === 'paint') {
        d = 'M72 60H112V104H72Z M80 104 74 188 M104 104 110 188 M92 60V52 M70 104h44';
        const prog = clamp(fx.progress || 0),
          n = prog * STROKES.length;
        a = STROKES.map((s, i) => {
          const u = clamp(n - i);
          if (u <= 0) return '';
          const m = u * (s.length - 1),
            j = Math.min(s.length - 2, Math.floor(m)),
            pts = s.slice(0, j + 1).map((q) => P(...q));
          pts.push(lerp(P(...s[j]), P(...s[j + 1]), m - j));
          return 'M' + pts.map(ps).join('L');
        }).join(' ');
        fixtureState = [{ kind: 'easel', anchor: P(92, 104), progress: prog }];
      }
      fxBase.setAttribute('d', d);
      fxAccent.setAttribute('d', a);
      const mug = p.fixture === 'coffee' && fx.cup;
      fxProp.setAttribute('d', mug ? PROPS.mug.d : '');
      fxProp.setAttribute('transform', mug ? `translate(${ps(MUG.table)})` : '');
    }
    function drawProp(pathEl, accentEl, kind, anchor, angle) {
      const def = PROPS[kind];
      if (!def) {
        pathEl.setAttribute('d', '');
        accentEl.setAttribute('d', '');
        return;
      }
      const tr = `translate(${ps(anchor)}) rotate(${r3(angle || 0)})`;
      pathEl.setAttribute('d', def.d);
      pathEl.setAttribute('transform', tr);
      accentEl.setAttribute('d', def.a || '');
      accentEl.setAttribute('transform', tr);
    }
    function render(input = {}) {
      const action = actions.includes(input.action) ? input.action : 'idle',
        phase = input.phase || 'perform',
        facing = input.facing === -1 ? -1 : 1;
      const key = `${input.token ?? input.sceneId ?? ''}:${action}:${phase}`,
        clock = Number(input.clock);
      if (key !== phaseKey || (input.interrupted && !lastInput?.interrupted)) {
        phaseFrom = lastPose ? clone(lastPose) : null;
        if (
          phase === 'perform' &&
          lastPose &&
          lastAction !== action &&
          Number.isFinite(clock) &&
          !['peek'].includes(action)
        )
          settle = { from: clone(lastPose), start: clock };
        phaseKey = key;
      }
      let p = computePose({ ...input, action }, phaseFrom);
      let settling = false;
      if (settle && phase === 'perform' && Number.isFinite(clock)) {
        const u = (clock - settle.start) / 170;
        if (u >= 0 && u < 1) {
          p = blend(settle.from, p, ease(u), p);
          settling = true;
        } else settle = null;
      } else if (phase !== 'perform') settle = null;
      if (input.held && !p.prop && !(action === 'carryFlower' && phase === 'finish')) p.prop = input.held;
      lastInput = { ...input };
      lastPose = clone(p);
      lastAction = action;
      // Gaze is a render-only head layer, applied after capture so it is never counted twice.
      let gazeWeight = ['pushups', 'coffee', 'sleep', 'meditate', 'tumble'].includes(action) ? 0 : 1;
      const gx = clamp(Number(input.look?.x) || 0, -1, 1) * gazeWeight,
        gy = clamp(Number(input.look?.y) || 0, -1, 1) * gazeWeight;
      const view = {
        ...p,
        tilt: p.tilt + gx * 0.07 + gy * 0.045,
        headShift: (p.headShift || 0) + gx * 2.2,
        headLift: (p.headLift || 0) + gy * 2.3,
      };
      const j = joints(view),
        boil = action === 'idle' && !settling ? 0 : Math.floor((Number(input.elapsed) || 0) / 125) % 3,
        t = (Number(input.elapsed) || 0) / 1000;
      facingGroup.setAttribute('transform', facing === -1 ? 'translate(120 0) scale(-1 1)' : '');
      const rot = ((view.rotate || 0) * 180) / Math.PI,
        pivot = input.pivot
          ? P(facing === -1 ? W - input.pivot.x : input.pivot.x, input.pivot.y)
          : P(j.head.x, j.head.y - 14);
      body.setAttribute('transform', rot ? `rotate(${r3(rot)} ${ps(pivot)})` : '');
      paths.backArm.setAttribute('d', limb(j.shoulder, j.leftElbow, j.leftHand, 1, boil));
      paths.frontArm.setAttribute('d', limb(j.shoulder, j.rightElbow, j.rightHand, 7, boil));
      paths.backLeg.setAttribute('d', limb(j.hip, j.leftKnee, j.leftFoot, 3, boil));
      paths.frontLeg.setAttribute('d', limb(j.hip, j.rightKnee, j.rightFoot, 5, boil));
      const tc = P(
        mix(j.shoulder.x, j.hip.x, 0.5) - 2.2 + jit(9, boil) * 0.8,
        mix(j.shoulder.y, j.hip.y, 0.5)
      );
      paths.torso.setAttribute('d', `M${ps(j.neck)}L${ps(j.shoulder)}Q${ps(tc)} ${ps(j.hip)}`);
      const footDir = (foot, knee) =>
        foot.y > FLOOR - 1.5 || p.root === 'seat'
          ? 'l5 .6'
          : `l${r3((foot.x - knee.x) / 9 + 3)} ${r3((foot.y - knee.y) / 12)}`;
      paths.feet.setAttribute(
        'd',
        `M${ps(j.leftFoot)}${footDir(j.leftFoot, j.leftKnee)} M${ps(j.rightFoot)}${footDir(j.rightFoot, j.rightKnee)}`
      );
      paths.hands.setAttribute('d', `M${ps(j.leftHand)}q1.4 1.6 1 3.2 M${ps(j.rightHand)}q1.6 1.4 1.2 3.2`);
      const ht = ((view.lean + view.tilt) * 180) / Math.PI;
      headGroup.setAttribute('transform', `translate(${ps(j.head)}) rotate(${r3(ht * 0.6)})`);
      paths.head.setAttribute('d', headPath(boil));
      const face = moodFace(p.face, input.mood),
        fm = faceMarkup(face, input.eyes || view.eyes || { x: gx, y: gy });
      const faceKey = `${face}|${fm.eyes}`;
      if (faceKey !== lastFace) {
        eyes.innerHTML = fm.eyes;
        faceExtra.innerHTML = fm.extra;
        lastFace = faceKey;
      }
      host.dataset && (host.dataset.face = face);
      drawing.dataset.face = face;
      drawing.dataset.blink = String(
        fm.blink &&
          [
            'idle',
            'look',
            'walk',
            'note',
            'read',
            'inspect',
            'work',
            'sit',
            'phone',
            'chart',
            'sketch',
            'measure',
          ].includes(action)
      );
      const sc = scarfGeometry(j, Math.max(p.wind || 0, Number(input.wind) || 0), t, view.rotate || 0, boil);
      paths.scarfBand.setAttribute(
        'd',
        `M${r3(sc.neck.x - 4.6)} ${r3(sc.neck.y - 1.4)}Q${r3(sc.neck.x + 0.8)} ${r3(sc.neck.y + 3.4)} ${r3(sc.neck.x + 5.4)} ${r3(sc.neck.y - 1.6)}`
      );
      paths.scarfTails.setAttribute(
        'd',
        sc.tails.map((q) => `M${ps(q.root)}Q${ps(q.mid)} ${ps(q.end)}`).join(' ')
      );
      const hand = j[p.propHand === 'left' ? 'leftHand' : 'rightHand'],
        second = j[p.secondaryHand === 'right' ? 'rightHand' : 'leftHand'];
      drawProp(prop, propAccent, p.prop, hand, p.propAngle);
      drawProp(secondary, secondaryAccent, p.secondary, second, p.secondaryAngle);
      particlePaths.forEach((path, i) => {
        const q = p.particles?.[i],
          def = q && PROPS[q.kind];
        path.setAttribute('d', def ? def.d + (def.a ? ' ' + def.a : '') : '');
        path.setAttribute(
          'transform',
          q ? `translate(${r3(q.x)} ${r3(q.y)}) rotate(${r3(q.angle || 0)}) scale(${r3(q.scale || 1)})` : ''
        );
        path.setAttribute('opacity', q ? String(r3(q.opacity ?? 1)) : '1');
        path.classList.toggle('resident-accent', !!q?.accent);
        path.style.stroke = q?.accent ? ACCENT : '';
      });
      gripPath.setAttribute('d', p.grip ? `M${ps(j.rightHand)}l-3-2v9q5 3 8-2` : '');
      hit.setAttribute(
        'd',
        `${paths.torso.getAttribute('d')} ${paths.backLeg.getAttribute('d')} ${paths.frontLeg.getAttribute('d')} ${paths.backArm.getAttribute('d')} ${paths.frontArm.getAttribute('d')}`
      );
      headHit.setAttribute('d', `M${r3(j.head.x - 7)} ${r3(j.head.y)}a7 7 0 1 0 14 0a7 7 0 1 0-14 0`);
      fixture(p, { ...input, action });
      const reflect = (q) => P(facing === -1 ? W - q.x : q.x, q.y),
        J = Object.fromEntries(Object.entries(j).map(([k, v]) => [k, reflect(v)]));
      const pairs = {
        torso: ['hip', 'shoulder'],
        leftUpperArm: ['shoulder', 'leftElbow'],
        leftForearm: ['leftElbow', 'leftHand'],
        rightUpperArm: ['shoulder', 'rightElbow'],
        rightForearm: ['rightElbow', 'rightHand'],
        leftThigh: ['hip', 'leftKnee'],
        leftShin: ['leftKnee', 'leftFoot'],
        rightThigh: ['hip', 'rightKnee'],
        rightShin: ['rightKnee', 'rightFoot'],
      };
      const bones = Object.fromEntries(Object.entries(pairs).map(([k, [a, b]]) => [k, r3(dist(j[a], j[b]))]));
      const contacts = [];
      for (const k of ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'])
        if (Math.abs(j[k].y - FLOOR) < 0.6)
          contacts.push({ kind: k, point: J[k], error: Math.abs(j[k].y - FLOOR) });
      if (p.root === 'seat')
        contacts.push({ kind: 'seat', point: J.hip, error: Math.abs(j.hip.y - p.hip.y) });
      if (p.grip) contacts.push({ kind: 'grip', point: J.rightHand, error: dist(j.rightHand, P(62, 85)) });
      const xs = Object.values(J).map((q) => q.x),
        ys = Object.values(J).map((q) => q.y);
      current = {
        action,
        phase,
        root: p.root,
        airborne: (p.air || 0) > 0.01,
        owner: input.token ?? input.sceneId ?? null,
        facing,
        joints: J,
        bones,
        contacts,
        reachErrors: {},
        head: J.head,
        face,
        settling,
        gaze: { x: gx, y: gy, weight: gazeWeight, headShift: gx * 2.2, headLift: gy * 2.3 },
        supportStage: p.supportStage || null,
        footClearance: { left: FLOOR - j.leftFoot.y, right: FLOOR - j.rightFoot.y },
        bounds: {
          left: Math.min(...xs) - 14,
          right: Math.max(...xs) + 14,
          top: Math.min(...ys) - 16,
          bottom: Math.max(...ys) + 3,
        },
        handProp: p.prop ? { kind: p.prop, hand: p.propHand || 'right', anchor: reflect(hand) } : null,
        secondaryProp: p.secondary
          ? { kind: p.secondary, hand: p.secondaryHand, anchor: reflect(second) }
          : null,
        airborneProps: (p.particles || []).map((q) => ({ ...q, x: facing === -1 ? W - q.x : q.x })),
        scarf: { tails: sc.tails.map((q) => reflect(q.end)) },
        fixtures: fixtureState.map((s) => ({
          ...s,
          owner: fixtureOwner,
          anchor: P(fixtureFacing === -1 ? W - s.anchor.x : s.anchor.x, s.anchor.y),
        })),
      };
      debug.replaceChildren();
      if (input.debug) {
        for (const v of Object.values(j))
          element('circle', { cx: v.x, cy: v.y, r: 1.7, fill: '#b1d5bd', stroke: 'none' }, debug);
        for (const c of contacts)
          element(
            'path',
            {
              d: `M${ps(facing === -1 ? P(W - c.point.x, c.point.y) : c.point)}h6`,
              stroke: '#e7b772',
              'stroke-width': 2,
            },
            debug
          );
      }
      return current;
    }
    render({ action: 'idle', phase: 'perform', progress: 0 });
    return {
      render,
      getState: () => clone(current),
      metrics: () => clone(current),
      clearFixtures,
      svg: drawing,
      bodyElement: body,
      gripElement: grip,
      destroy() {
        drawing.remove();
        fixtureSvg?.remove();
        current = null;
      },
      get input() {
        return lastInput;
      },
    };
  }
  function solvePose(input) {
    const p = computePose(input, null),
      j = joints(p);
    return { pose: p, joints: j };
  }
  window.StudioCharacterRig = Object.freeze({
    width: W,
    height: H,
    floor: FLOOR,
    actions: Object.freeze(actions),
    footprints,
    lengths: L,
    solvePose,
    create,
  });
})();

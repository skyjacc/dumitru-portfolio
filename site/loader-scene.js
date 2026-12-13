/* Laptop artwork and full-size studio preview: a dot-matrix lakeside with a willow and a swing.
   The season follows the visitor's real date. QA overrides:
   ?season=winter|earlywinter|spring|summer|autumn  or  ?day=1..365 */
(() => {
  'use strict';
  const loader = document.querySelector('#studio-loader[data-preview],.laptop-screen');
  const embedded = loader?.classList.contains('laptop-screen');
  const trigger = loader?.closest('#enter-work');
  if (
    !loader ||
    loader.dataset.ready ||
    document.documentElement.hasAttribute('data-entry-recovery') ||
    loader.querySelector('canvas.loader-scene') ||
    matchMedia('(forced-colors: active)').matches
  )
    return;
  const canvas = document.createElement('canvas');
  canvas.className = 'loader-scene';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  loader.insertBefore(canvas, loader.firstChild);
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let reduced = !motion.matches;

  /* ---------- maths ---------- */
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const tab = new Float32Array(16384);
  {
    let s = 987654321;
    for (let i = 0; i < tab.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      tab[i] = s / 4294967296;
    }
  }
  const vn = (x, y) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      xf = x - xi,
      yf = y - yi;
    const x0 = xi & 127,
      x1 = (xi + 1) & 127,
      y0 = (yi & 127) << 7,
      y1 = ((yi + 1) & 127) << 7;
    const a = tab[y0 | x0],
      b = tab[y0 | x1],
      c = tab[y1 | x0],
      d = tab[y1 | x1];
    const u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y) =>
    vn(x, y) * 0.57 + vn(x * 2.03 + 17, y * 2.03 + 5) * 0.29 + vn(x * 4.1 + 3, y * 4.1 + 11) * 0.14;
  const hash = (x, y, z) => {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const rng = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rampAt = (ramp, t) => {
    const f = clamp(t) * (ramp.length - 1),
      i = Math.min(ramp.length - 2, Math.floor(f)),
      k = f - i;
    return [
      lerp(ramp[i][0], ramp[i + 1][0], k),
      lerp(ramp[i][1], ramp[i + 1][1], k),
      lerp(ramp[i][2], ramp[i + 1][2], k),
    ];
  };

  /* ---------- season from the calendar ---------- */
  // [day of year, leaf cover, autumn colour, snow, blossom]
  const KEYS = [
    [15, 0, 0, 1, 0],
    [59, 0, 0, 0.7, 0],
    [79, 0, 0, 0.1, 0],
    [105, 0.5, 0, 0, 1],
    [140, 0.9, 0, 0, 0.2],
    [172, 1, 0, 0, 0],
    [237, 1, 0.1, 0, 0],
    [268, 0.85, 0.7, 0, 0],
    [293, 0.55, 1, 0, 0],
    [319, 0.12, 0.8, 0, 0],
    [335, 0, 0.4, 0.25, 0],
    [359, 0, 0, 0.8, 0],
  ];
  function seasonParams(day) {
    const n = KEYS.length;
    if (day < KEYS[0][0]) day += 365;
    let i = n - 1;
    for (let j = 0; j < n; j++) if (KEYS[j][0] <= day) i = j;
    const a = KEYS[i],
      b = i === n - 1 ? [KEYS[0][0] + 365, ...KEYS[0].slice(1)] : KEYS[i + 1];
    const s = smooth(0, 1, (day - a[0]) / (b[0] - a[0]));
    const m = (k) => a[k] + (b[k] - a[k]) * s;
    return { leaf: m(1), autumn: m(2), snow: m(3), blossom: m(4) };
  }
  const query = new URLSearchParams(location.search);
  const now = new Date();
  // Map local calendar dates onto a fixed 365-day palette, independent of DST.
  let day = (Date.UTC(2025, now.getMonth(), now.getDate()) - Date.UTC(2025, 0, 0)) / 864e5;
  const named = {
    winter: 20,
    latewinter: 68,
    spring: 120,
    summer: 185,
    autumn: 280,
    lateautumn: 318,
    earlywinter: 340,
  };
  const requested = Number(query.get('day'));
  if (Number.isInteger(named[query.get('season')])) day = named[query.get('season')];
  if (Number.isInteger(requested) && requested >= 1 && requested <= 365) day = requested;
  const date = loader.querySelector('time');
  if (date) {
    const simulated = new Date(2025, 0, day);
    const local = query.has('season') || query.has('day') ? simulated : now;
    const month = String(local.getMonth() + 1).padStart(2, '0');
    const number = String(local.getDate()).padStart(2, '0');
    date.dateTime = month + '-' + number;
    date.textContent = local.toLocaleDateString(document.documentElement.lang || 'en', {
      day: '2-digit',
      month: 'short',
    });
  }
  const P = seasonParams(day);
  P.litter = clamp(P.autumn * (1.15 - P.leaf) * 1.3) * (1 - clamp(P.snow * 1.6));
  const seasonName =
    P.snow > 0.12
      ? 'winter'
      : P.blossom > 0.5
        ? 'spring'
        : P.autumn > 0.35
          ? 'autumn'
          : P.leaf > 0.55
            ? 'summer'
            : P.leaf > 0.25
              ? 'spring'
              : 'winter';
  const W = (() => {
    const w = {
      summer: P.leaf * (1 - P.autumn) * (1 - P.blossom * 0.6),
      autumn: P.autumn,
      spring: P.blossom,
      winter: (1 - P.leaf) * (1 - P.autumn) * (1 - P.blossom),
    };
    const sum = w.summer + w.autumn + w.spring + w.winter || 1;
    for (const k in w) w[k] /= sum;
    return w;
  })();
  const SUN = 1 - clamp(P.snow * 1.2) * 0.7;
  /* Two renderers: 'art' converts the generated season frames in /hero/loader/ to dots,
    'code' draws the whole scene procedurally (also the fallback if the frames fail to load). */
  const DEFAULT_MODE = 'art';
  let mode = ['art', 'code'].includes(query.get('scene')) ? query.get('scene') : DEFAULT_MODE;
  const ART = {
    base: '/hero/loader/',
    // key frame = the day it is shown in full; days between blend the two neighbours
    frames: [
      ['winter', 20],
      ['latewinter', 68],
      ['spring', 120],
      ['summer', 185],
      ['autumn', 280],
      ['lateautumn', 318],
      ['earlywinter', 340],
    ],
    // measured on the original frame with the swing, in 0..1 frame coordinates
    swing: { lx: 0.4363, ly: 0.11, rx: 0.519, ry: 0.095, cx: 0.4775, cy: 0.735, hw: 0.053, ht: 0.0115 },
    aspect: 768 / 429,
  };
  function artPair(d) {
    const f = ART.frames;
    if (d < f[0][1]) d += 365;
    let i = f.length - 1;
    for (let j = 0; j < f.length; j++) if (f[j][1] <= d) i = j;
    const a = f[i],
      b = i === f.length - 1 ? [f[0][0], f[0][1] + 365] : f[i + 1];
    // linear over the whole interval: every day a little more of the next frame
    const t = clamp((d - a[1]) / (b[1] - a[1]));
    return [
      [a[0], 1 - t],
      [b[0], t],
    ].filter((p) => p[1] > 0.002);
  }
  const art = {
    ready: false,
    imgs: [],
    mask: null,
    G: null,
    water: null,
    sway: null,
    crop: null,
    flowers: [],
  };
  /* ---------- colours ---------- */
  const SETS = {
    summer: {
      skyTop: [88, 150, 200],
      skyHor: [196, 222, 226],
      mist: [138, 160, 178],
      shore: [30, 64, 36],
      wFar: [70, 168, 180],
      wNear: [20, 110, 128],
      gA: [84, 146, 30],
      gB: [150, 190, 52],
      gDark: [26, 56, 18],
    },
    autumn: {
      skyTop: [118, 148, 168],
      skyHor: [224, 208, 172],
      mist: [164, 154, 142],
      shore: [100, 66, 32],
      wFar: [84, 140, 146],
      wNear: [28, 94, 110],
      gA: [190, 144, 38],
      gB: [228, 186, 62],
      gDark: [76, 54, 20],
    },
    spring: {
      skyTop: [104, 166, 214],
      skyHor: [214, 232, 236],
      mist: [146, 170, 188],
      shore: [58, 102, 54],
      wFar: [90, 172, 188],
      wNear: [28, 120, 144],
      gA: [92, 156, 52],
      gB: [164, 204, 90],
      gDark: [32, 66, 28],
    },
    winter: {
      skyTop: [118, 132, 152],
      skyHor: [212, 218, 226],
      mist: [150, 160, 178],
      shore: [60, 70, 84],
      wFar: [100, 116, 136],
      wNear: [42, 60, 84],
      gA: [146, 134, 90],
      gB: [110, 102, 76],
      gDark: [48, 48, 48],
    },
  };
  const PAL = {};
  for (const key of Object.keys(SETS.summer))
    PAL[key] = [0, 1, 2].map((c) => Object.keys(W).reduce((s, k) => s + SETS[k][key][c] * W[k], 0));
  const SNOW = [228, 235, 246];
  const BARK = [
    [14, 10, 8],
    [30, 21, 14],
    [50, 35, 23],
    [76, 54, 34],
    [106, 77, 50],
    [140, 104, 68],
    [172, 134, 92],
  ];
  const L_SUMMER = [
    [14, 34, 12],
    [28, 60, 18],
    [50, 94, 24],
    [84, 132, 32],
    [134, 174, 46],
    [190, 210, 86],
    [232, 236, 150],
  ];
  const L_AUTUMN = [
    [60, 26, 10],
    [112, 48, 14],
    [170, 84, 20],
    [214, 128, 30],
    [238, 170, 52],
    [248, 208, 98],
    [252, 234, 160],
  ];
  const L_RED = [
    [50, 16, 10],
    [96, 28, 16],
    [146, 44, 24],
    [190, 70, 34],
    [220, 110, 50],
    [240, 160, 90],
    [250, 210, 150],
  ];
  const L_SPRING = [
    [24, 54, 22],
    [48, 96, 34],
    [86, 144, 50],
    [130, 184, 70],
    [176, 214, 104],
    [214, 236, 150],
    [240, 248, 200],
  ];
  const L_DULL = [
    [34, 30, 20],
    [58, 50, 32],
    [88, 76, 48],
    [120, 104, 68],
    [150, 134, 92],
    [182, 166, 122],
    [210, 198, 160],
  ];
  function leafColor(tone, r1, r2) {
    if (P.blossom > 0.05 && r2 < P.blossom * 0.3) {
      const k = 0.8 + 0.35 * tone;
      return r2 < P.blossom * 0.1 ? [248 * k, 240 * k, 242 * k] : [236 * k, 176 * k, 198 * k];
    }
    let c = rampAt(L_SUMMER, tone);
    const a = clamp(P.autumn * 1.3 + (r1 - 0.5) * (P.autumn > 0.05 ? 0.9 : 0));
    if (a > 0) {
      const c2 = rampAt(r1 < 0.2 ? L_RED : L_AUTUMN, tone);
      c = c.map((v, k) => lerp(v, c2[k], a));
    }
    if (P.blossom > 0) {
      const c3 = rampAt(L_SPRING, tone);
      c = c.map((v, k) => lerp(v, c3[k], P.blossom * 0.65));
    }
    if (W.winter > 0.05) {
      const c4 = rampAt(L_DULL, tone);
      c = c.map((v, k) => lerp(v, c4[k], W.winter * 0.6));
    }
    return c;
  }

  /* Fixed output palette; every dot is snapped to its nearest entry (32^3 lookup table). */
  const PALETTE = [
    [6, 8, 10],
    [16, 20, 22],
    [28, 32, 36],
    [52, 58, 70],
    [80, 88, 104],
    [112, 120, 138],
    [146, 154, 170],
    [180, 188, 202],
    [210, 216, 226],
    [234, 238, 244],
    [252, 252, 250],
    [64, 110, 160],
    [92, 138, 186],
    [124, 166, 206],
    [160, 192, 222],
    [196, 218, 234],
    [10, 46, 58],
    [14, 72, 86],
    [20, 100, 116],
    [34, 128, 142],
    [62, 156, 166],
    [106, 186, 192],
    [160, 214, 214],
    [212, 240, 236],
    [14, 32, 12],
    [24, 50, 16],
    [36, 72, 20],
    [52, 96, 26],
    [74, 122, 30],
    [102, 148, 38],
    [136, 174, 50],
    [172, 198, 70],
    [206, 220, 104],
    [232, 236, 150],
    [60, 62, 40],
    [92, 92, 58],
    [128, 124, 82],
    [164, 158, 112],
    [26, 18, 12],
    [44, 30, 20],
    [66, 46, 30],
    [92, 64, 40],
    [124, 88, 54],
    [160, 118, 74],
    [196, 152, 100],
    [226, 188, 136],
    [104, 44, 14],
    [150, 66, 18],
    [196, 96, 24],
    [226, 134, 36],
    [242, 172, 56],
    [248, 206, 96],
    [252, 232, 156],
    [128, 34, 24],
    [190, 70, 50],
    [226, 156, 174],
    [246, 206, 218],
    [255, 244, 214],
    [150, 186, 34],
    [184, 210, 48],
    [214, 228, 70],
    [236, 240, 112],
    [118, 160, 40],
    [96, 200, 206],
    [138, 222, 222],
    [184, 236, 232],
    [226, 236, 240],
    [168, 182, 198],
    [132, 148, 168],
  ];
  const PN = PALETTE.length,
    PR = new Uint8Array(PN),
    PG = new Uint8Array(PN),
    PB = new Uint8Array(PN);
  PALETTE.forEach((c, i) => {
    PR[i] = c[0];
    PG[i] = c[1];
    PB[i] = c[2];
  });
  // A small screen uses a fraction of 32³ colours. Cache only the entries we draw.
  const LUT = new Uint8Array(32768).fill(255);
  function paletteIndex(index) {
    if (LUT[index] !== 255) return LUT[index];
    const r0 = (index >> 10) * 8 + 4,
      g0 = ((index >> 5) & 31) * 8 + 4,
      b0 = (index & 31) * 8 + 4;
    let best = 0,
      bd = Infinity;
    for (let k = 0; k < PN; k++) {
      const dr = r0 - PR[k],
        dg = g0 - PG[k],
        db = b0 - PB[k],
        rm = (r0 + PR[k]) / 2;
      const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    LUT[index] = best;
    return best;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.47) * 22);

  /* ---------- scratch colour registers ---------- */
  let R = 0,
    G = 0,
    B = 0;
  const set = (c) => {
    R = c[0];
    G = c[1];
    B = c[2];
  };
  const mix = (r, g, b, t) => {
    R += (r - R) * t;
    G += (g - G) * t;
    B += (b - B) * t;
  };
  const mixA = (c, t) => mix(c[0], c[1], c[2], t);

  /* ---------- buffers ---------- */
  const HZ = 0.47,
    GR = 0.73;
  const off = document.createElement('canvas'),
    octx = off.getContext('2d');
  const bloomC = document.createElement('canvas'),
    bctx = bloomC.getContext('2d');
  const tiny = document.createElement('canvas'),
    tctx = tiny.getContext('2d');
  const tile = document.createElement('canvas');
  let cols = 0,
    rows = 0,
    N = 0,
    cellD = 4,
    dotsW = 0,
    dotsH = 0,
    pattern = null,
    img = null,
    bloomImg = null;
  let bg = null,
    buf = null,
    fg = null,
    woodC = null,
    woodA = null,
    crownC = null,
    crownA = null;
  let limbs = [],
    strands = [],
    strandPix = null,
    geo = null;
  let parts = { snow: [], leaf: [], petal: [], mote: [] },
    fish = null;

  function build() {
    const cw = Math.max(1, embedded ? loader.clientWidth : innerWidth);
    const ch = Math.max(1, embedded ? loader.clientHeight : innerHeight);
    let dpr = embedded ? 2 : Math.min(devicePixelRatio || 1, 2);
    if (cw * ch * dpr * dpr > 6e6) dpr = Math.sqrt(6e6 / (cw * ch));
    const cellCss = embedded ? Math.max(1.3, cw / 165) : clamp(Math.min(ch / 150, cw / 105), 3, 5.5);
    cellD = Math.max(embedded ? 2 : 3, Math.round(cellCss * dpr));
    cols = Math.ceil((cw * dpr) / cellD);
    rows = Math.ceil((ch * dpr) / cellD);
    N = cols * rows;
    dotsW = cols * cellD;
    dotsH = rows * cellD;
    canvas.width = dotsW;
    canvas.height = dotsH;
    off.width = bloomC.width = cols;
    off.height = bloomC.height = rows;
    tiny.width = Math.max(1, Math.ceil(cols / 4));
    tiny.height = Math.max(1, Math.ceil(rows / 4));
    img = octx.createImageData(cols, rows);
    bloomImg = bctx.createImageData(cols, rows);
    buf = new Float32Array(N * 3);
    bg = new Float32Array(N * 3);
    fg = new Uint8Array(N);

    tile.width = tile.height = cellD;
    const tc = tile.getContext('2d');
    tc.fillStyle = '#000';
    tc.fillRect(0, 0, cellD, cellD);
    const gr = tc.createRadialGradient(cellD / 2, cellD / 2, 0, cellD / 2, cellD / 2, cellD * 0.5);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.6, '#f4f4f4');
    gr.addColorStop(0.85, '#808080');
    gr.addColorStop(1, '#000');
    tc.fillStyle = gr;
    tc.fillRect(0, 0, cellD, cellD);
    pattern = ctx.createPattern(tile, 'repeat');

    const halfW = cols / rows / 2;
    const trunkW = Math.min(0.17, halfW * 0.42);
    const trunkX = Math.min(halfW - trunkW * 0.9, 0.56);
    const swingX = Math.max(Math.min(0, trunkX - 0.42), 0.13 - halfW);
    const D = trunkX - swingX;
    geo = { halfW, trunkX, trunkW, swingX, D, sunU: Math.max(-halfW + 0.12, swingX - 0.34), sunV: 0.17 };
    buildParticles();
    if (mode === 'art') {
      if (art.ready) buildArt();
      return;
    }
    buildBackground();
    buildTree();
    fish = { next: 2 + Math.random() * 3, start: -1 };
  }
  const X = (u) => u * rows + cols / 2;

  /* ---------- static background: sky, mist, far shore, water base, grass ---------- */
  function buildBackground() {
    const { halfW, swingX, trunkX, sunU, sunV, D } = geo;
    const treeH = new Float32Array(cols),
      mistH = new Float32Array(cols);
    const mx = swingX + 0.04;
    for (let x = 0; x < cols; x++) {
      const u = (x + 0.5 - cols / 2) / rows;
      treeH[x] =
        0.012 +
        0.03 * fbm(u * 8 + 2, 1.3) ** 1.4 +
        0.012 * vn(u * 24, 3) ** 2 +
        0.02 * smooth(-halfW + 0.35, -halfW, u);
      mistH[x] =
        0.25 * Math.exp(-(((u - mx) / (0.16 + 0.12 * D)) ** 2)) +
        0.07 * Math.exp(-(((u - mx + 0.4) / 0.3) ** 2)) +
        0.025 * vn(u * 10, 6);
    }
    const cloudAmt = 0.22 + 0.45 * W.winter,
      cloudCol = W.winter > 0.5 ? [204, 208, 218] : [246, 246, 244];
    const shCx = (swingX + trunkX) / 2 + 0.04,
      shRx = D * 0.55 + 0.1;
    for (let y = 0; y < rows; y++) {
      const v = (y + 0.5) / rows;
      for (let x = 0; x < cols; x++) {
        const u = (x + 0.5 - cols / 2) / rows,
          i = y * cols + x;
        if (v < HZ) {
          set(PAL.skyTop);
          mixA(PAL.skyHor, Math.pow(v / HZ, 1.25));
          mix(
            cloudCol[0],
            cloudCol[1],
            cloudCol[2],
            clamp((fbm(u * 2.6 + 5, v * 6.5) - 0.5) * 2.4) * cloudAmt
          );
          const sd = (u - sunU) ** 2 + ((v - sunV) * 1.2) ** 2;
          mix(255, 240, 200, Math.exp(-sd / 0.025) * 0.55 * SUN);
          const mh = mistH[x];
          if (v > HZ - mh) {
            const e = (v - (HZ - mh)) / mh;
            mixA(
              PAL.mist,
              clamp(0.42 + 0.38 * e + (vn(u * 14, v * 40) - 0.5) * 0.2 + (vn(u * 3, v * 12) - 0.5) * 0.25)
            );
            const ridge = vn(u * 30, v * 3) * 0.5 + vn(u * 9, v * 20) * 0.5;
            if (ridge > 0.62) mix(PAL.mist[0] * 0.82, PAL.mist[1] * 0.86, PAL.mist[2] * 0.9, 0.35);
            if (e < 0.04) mix(236, 242, 246, 0.3 * SUN);
          }
          const th = treeH[x];
          if (v > HZ - th) {
            const e = (v - (HZ - th)) / th,
              n = vn(x * 0.8, y * 0.8);
            set(PAL.shore);
            const k = 0.62 + 0.5 * n;
            R *= k;
            G *= k;
            B *= k;
            if (e < 0.3)
              mix(
                PAL.shore[0] * 1.6 + 30,
                PAL.shore[1] * 1.5 + 30,
                PAL.shore[2] * 1.4 + 20,
                0.3 * (1 - e / 0.3) * SUN
              );
            if (P.snow > 0.1 && hash(x, y, 7) < P.snow * 0.55 * (1 - e)) mixA(SNOW, 0.8);
          }
        } else if (v < GR) {
          const d = (v - HZ) / (GR - HZ);
          set(PAL.wFar);
          mixA(PAL.wNear, Math.pow(d, 0.8));
          if (v - HZ < 0.012)
            mix(PAL.shore[0] * 0.5, PAL.shore[1] * 0.5, PAL.shore[2] * 0.5, 0.55 * (1 - (v - HZ) / 0.012));
        } else {
          const g = (v - GR) / (1 - GR),
            dep = 0.1 + g,
            pu = u / dep,
            pv = 1 / dep;
          const n1 = vn(pu * 6, pv * 2.2),
            n2 = fbm(pu * 1.6 + 9, pv * 0.8),
            n3 = vn(pu * 22, pv * 9);
          set(PAL.gA);
          mixA(PAL.gB, clamp(n2 * 1.3 - 0.25));
          const k = 0.78 + 0.3 * n3 + 0.1 * n1;
          R *= k;
          G *= k;
          B *= k;
          const dap = clamp((fbm(u * 5 + 1, v * 9) - 0.48) * 3) * SUN;
          mix(
            Math.min(255, PAL.gB[0] * 1.25 + 20),
            Math.min(255, PAL.gB[1] * 1.2 + 20),
            PAL.gB[2] * 1.1,
            dap * 0.45
          );
          const es =
            ((u - shCx) / shRx) ** 2 + ((v - (GR + 0.1)) / 0.075) ** 2 + (fbm(u * 6, v * 10) - 0.5) * 0.7;
          const shade = es < 1 ? smooth(1, 0.5, es) : 0;
          const nearTrunk =
            clamp(1 - Math.abs(u - (trunkX + 0.06)) / 0.14) *
            smooth(GR + 0.02, GR + 0.1, v) *
            (v < 0.86 ? 1 : 0);
          mixA(PAL.gDark, Math.max(shade * 0.78, nearTrunk * 0.6));
          if (g < 0.03) mix(18, 54, 56, 0.6 * (1 - g / 0.03));
          if (g < 0.07 && hash(x, y, 13) < 0.1 * (P.leaf + 0.25)) mixA(PAL.gDark, 0.8);
          if (hash(x, y, 31) > 1 - (0.035 * P.blossom + 0.006 * W.summer)) {
            const f = hash(x, y, 33);
            mix(f < 0.5 ? 250 : 248, f < 0.5 ? 248 : 226, f < 0.5 ? 240 : 120, 0.9);
          }
          if (P.litter > 0.02 && hash(x, y, 37) < P.litter * 0.2) {
            const c = rampAt(hash(x, y, 39) < 0.25 ? L_RED : L_AUTUMN, 0.3 + 0.5 * hash(x, y, 41));
            mixA(c, 0.9);
          }
          if (P.snow > 0.01) {
            const m = clamp((P.snow * 1.25 - fbm(pu * 2.5 + 3, pv * 1.2)) * 5);
            mix(SNOW[0] * (0.92 + 0.08 * n3), SNOW[1] * (0.92 + 0.08 * n3), SNOW[2], m);
            if (shade > 0) mix(186, 198, 226, m * shade * 0.5);
          }
        }
        const j = i * 3;
        bg[j] = R;
        bg[j + 1] = G;
        bg[j + 2] = B;
      }
    }
  }

  /* ---------- static tree: trunk, limbs, twigs, crown; animated fronds ---------- */
  function buildTree() {
    const { trunkX: T, swingX: S, D, sunU, sunV } = geo,
      rnd = rng(4242);
    woodC = new Float32Array(N * 3);
    woodA = new Uint8Array(N);
    crownC = new Float32Array(N * 3);
    crownA = new Uint8Array(N);
    const putW = (x, y, c) => {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || y < 0 || x >= cols || y >= rows) return;
      const i = y * cols + x;
      woodC[i * 3] = c[0];
      woodC[i * 3 + 1] = c[1];
      woodC[i * 3 + 2] = c[2];
      woodA[i] = 1;
    };
    // trunk
    const baseV = 0.8;
    for (let y = 0; y < rows * baseV + 2; y++) {
      const v = y / rows,
        flare = 0.075 * Math.pow(smooth(0.6, 0.8, v), 1.6);
      const lx = X(T - flare + 0.012 * Math.sin(v * 8 + 1) + 0.012 * (vn(v * 7, 3) - 0.5));
      const w = (geo.trunkW + flare * 0.5) * rows;
      for (let x = Math.max(0, Math.floor(lx)); x < Math.min(cols, lx + w); x++) {
        const q = (x - lx) / w,
          groove = vn(x * 1.2, y * 0.055),
          fine = vn(x * 3, y * 0.4);
        let tone = 0.16 + 0.5 * Math.pow(1 - q, 1.6) + 0.3 * (groove - 0.5) + 0.14 * (fine - 0.5);
        if (x - lx < 1.5) tone += 0.14;
        const c = rampAt(BARK, tone);
        if (P.leaf > 0.3 && groove > 0.6 && q < 0.45) {
          c[1] += 16;
          c[0] -= 4;
        }
        putW(x, y, c);
      }
    }
    // limbs as cubic Béziers in (u, v) units
    const defs = [
      {
        p: [
          [T + 0.04, 0.36],
          [T - 0.25 * D, 0.03],
          [S + 0.28 * D, 0],
          [S - 0.55 * D, 0.13],
        ],
        r0: 0.034,
        r1: 0.007,
      },
      {
        p: [
          [T + 0.03, 0.21],
          [T - 0.2 * D, -0.03],
          [S + 0.1 * D, -0.07],
          [S - 0.85 * D, -0.03],
        ],
        r0: 0.022,
        r1: 0.006,
      },
      {
        p: [
          [T + 0.02, 0.31],
          [T - 0.18 * D, 0.21],
          [T - 0.38 * D, 0.2],
          [T - 0.55 * D, 0.29],
        ],
        r0: 0.016,
        r1: 0.005,
      },
    ];
    limbs = defs.map((d) => {
      const pts = [],
        n = Math.ceil((D + 0.6) * rows * 1.6);
      for (let k = 0; k <= n; k++) {
        const t = k / n,
          a = (1 - t) ** 3,
          b = 3 * (1 - t) ** 2 * t,
          c = 3 * (1 - t) * t * t,
          e = t ** 3;
        const u = d.p[0][0] * a + d.p[1][0] * b + d.p[2][0] * c + d.p[3][0] * e;
        const v = d.p[0][1] * a + d.p[1][1] * b + d.p[2][1] * c + d.p[3][1] * e;
        pts.push({ x: X(u), y: v * rows, r: lerp(d.r0, d.r1, t) * rows, t });
      }
      return pts;
    });
    for (const pts of limbs)
      for (const p of pts) {
        const r = Math.max(0.6, p.r);
        for (let y = Math.floor(p.y - r); y <= Math.ceil(p.y + r); y++)
          for (let x = Math.floor(p.x - r); x <= Math.ceil(p.x + r); x++) {
            const dx = x - p.x,
              dy = y - p.y;
            if (dx * dx + dy * dy > r * r) continue;
            let tone = 0.38 - ((dx + dy) / (r * 2.4)) * 0.34 + (vn(x * 0.5, y * 0.5) - 0.5) * 0.26;
            if (dy < -r * 0.5) tone += 0.1;
            putW(x, y, rampAt(BARK, tone));
          }
      }
    // twigs
    for (let k = 0; k < 70; k++) {
      const pts = limbs[k % 2],
        p = pts[Math.floor((0.2 + rnd() * 0.78) * pts.length)];
      let x = p.x,
        y = p.y,
        a = Math.PI / 2 + (rnd() - 0.5) * 2.2;
      const len = rows * (0.02 + rnd() * 0.06);
      for (let s = 0; s < len; s++) {
        a += (rnd() - 0.5) * 0.4;
        x += Math.cos(a) * 0.8;
        y += Math.sin(a) * 0.8;
        putW(x, y, rampAt(BARK, 0.3 + rnd() * 0.15));
      }
    }
    // crown: Gaussian clumps along the limbs, lit from the upper left
    const Dn = new Float32Array(N);
    if (P.leaf > 0.02) {
      for (let li = 0; li < limbs.length; li++) {
        const pts = limbs[li];
        for (let k = 0; k < pts.length; k += 2) {
          const p = pts[k];
          if (p.t < 0.18 || rnd() > P.leaf * 0.9) continue;
          const r = rows * (0.012 + 0.03 * rnd()) * (0.45 + 0.75 * P.leaf),
            cx = p.x + (rnd() - 0.5) * r * 1.6,
            cy = p.y + (rnd() - 0.25) * r * 1.4;
          const R2 = r * 2;
          for (let y = Math.max(0, Math.floor(cy - R2)); y <= Math.min(rows - 1, Math.ceil(cy + R2)); y++)
            for (let x = Math.max(0, Math.floor(cx - R2)); x <= Math.min(cols - 1, Math.ceil(cx + R2)); x++)
              Dn[y * cols + x] += Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
        }
      }
      const sx = X(sunU),
        sy = sunV * rows;
      for (let y = 1; y < rows - 1; y++)
        for (let x = 1; x < cols - 1; x++) {
          const i = y * cols + x;
          if (Dn[i] < 0.05) continue;
          const n = fbm(x * 0.18, y * 0.18);
          if (Dn[i] * (0.6 + 0.8 * n) < 0.62 || hash(x, y, 3) < 0.06) continue;
          const gx = Dn[i + 1] - Dn[i - 1],
            gy = Dn[i + cols] - Dn[i - cols],
            gm = Math.hypot(gx, gy) + 1e-3;
          const lit = ((0.7 * gx + 0.7 * gy) / gm) * clamp(gm * 3);
          const sunP = clamp(1 - (Math.hypot(x - sx, y - sy) / rows) * 1.4);
          const tone =
            0.4 +
            0.3 * lit +
            0.25 * (n - 0.5) +
            0.18 * sunP -
            0.14 * clamp(Dn[i] - 1.4) +
            (hash(x, y, 5) - 0.5) * 0.22;
          const c = leafColor(tone, hash(x, y, 9), hash(x, y, 11));
          crownC[i * 3] = c[0];
          crownC[i * 3 + 1] = c[1];
          crownC[i * 3 + 2] = c[2];
          crownA[i] = 1;
        }
    }
    // snow on top edges
    if (P.snow > 0.02)
      for (let y = 1; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          if (
            (woodA[i] || crownA[i]) &&
            !woodA[i - cols] &&
            !crownA[i - cols] &&
            hash(x, y, 17) < P.snow * 0.95
          ) {
            const t = woodA[i] ? woodC : crownC;
            t[i * 3] = 238;
            t[i * 3 + 1] = 243;
            t[i * 3 + 2] = 250;
          }
        }
    // willow fronds
    strands = [];
    const pix = [];
    const sPx = X(S),
      rr = rng(777),
      sx = X(sunU),
      sy = sunV * rows;
    for (let li = 0; li < limbs.length; li++) {
      const pts = limbs[li];
      for (let k = 0; k < pts.length; k++) {
        const p = pts[k];
        if (p.t < 0.15 || p.x < -2 || p.x > cols + 2) continue;
        if (rr() > (P.leaf > 0.1 ? 0.55 : 0.38) * (li === 2 ? 0.6 : 1)) continue;
        let y0 = Math.round(p.y + p.r * 0.7);
        const xr = Math.round(p.x);
        for (let g = 0; g < 30 && y0 < rows - 1 && xr >= 0 && xr < cols && crownA[y0 * cols + xr]; g++) y0++;
        let L = rows * (0.1 + 0.42 * rr() ** 1.3) * (li === 1 ? 0.75 : 1);
        if (Math.abs(p.x - sPx) < rows * 0.12) L *= 0.25;
        L = Math.floor(Math.min(L, rows * 0.7 - y0));
        if (L < 3) continue;
        const id = strands.length,
          off0 = pix.length;
        for (let s = 0; s < L; s++) {
          const f = s / L;
          if (hash(id, s, 21) < P.leaf * (1.05 - 0.45 * f)) {
            const sunP = clamp(1 - (Math.hypot(p.x - sx, y0 + s - sy) / rows) * 1.4);
            const c = leafColor(
              0.3 + 0.35 * hash(id, s, 23) + 0.2 * f + 0.2 * sunP,
              hash(id, s, 25),
              hash(id, s, 27)
            );
            const side = hash(id, s, 29) < 0.45 ? (hash(id, s, 31) < 0.5 ? -1 : 1) : 0;
            pix.push(c[0], c[1], c[2], 1, side);
          } else if (P.leaf < 0.4 || hash(id, s, 33) < 0.5) {
            if (P.snow > 0.05 && hash(id, s, 35) < 0.12 * P.snow) pix.push(232, 238, 246, 0.95, 0);
            else {
              const c = rampAt(BARK, 0.42 + 0.1 * hash(id, s, 37));
              pix.push(c[0], c[1], c[2], 0.85, 0);
            }
          } else pix.push(0, 0, 0, 0, 0);
        }
        strands.push({ x: p.x, y: y0, L, ph: rr() * 6.3, off: off0 });
      }
    }
    strandPix = Float32Array.from(pix);
  }

  /* ---------- particles ---------- */
  function buildParticles() {
    const rnd = rng(31337),
      area = cols * rows;
    const mk = (n, f) => Array.from({ length: Math.max(0, Math.round(n)) }, f);
    parts.snow = mk((clamp(P.snow * 1.2) * area) / 200, () => ({
      x: rnd() * cols,
      y: rnd() * rows,
      vy: rows * (0.04 + rnd() * 0.06),
      ph: rnd() * 6.3,
      big: rnd() < 0.3,
    }));
    parts.leaf = mk(((P.autumn * (0.35 + P.leaf) + P.litter * 0.15) * area) / 2000, () => ({
      x: rnd() * cols,
      y: rnd() * rows,
      vy: rows * (0.025 + rnd() * 0.035),
      ph: rnd() * 6.3,
      c: rampAt(rnd() < 0.25 ? L_RED : L_AUTUMN, 0.45 + rnd() * 0.35),
    }));
    parts.petal = mk((P.blossom * area) / 1500, () => ({
      x: rnd() * cols,
      y: rnd() * rows,
      vy: rows * (0.015 + rnd() * 0.025),
      ph: rnd() * 6.3,
    }));
    parts.mote = mk((W.summer * SUN * area) / 1700, () => ({
      x: rnd() * cols,
      y: rnd() * rows * 0.7,
      ph: rnd() * 6.3,
      sp: 0.3 + rnd() * 0.5,
    }));
  }
  function stepParticles(dt, t) {
    const respawn = (p) => {
      p.y = -2;
      p.x = Math.random() * cols;
    };
    for (const p of parts.snow) {
      p.y += p.vy * dt * (p.big ? 1.25 : 1);
      p.x += Math.sin(t * 1.1 + p.ph) * rows * 0.05 * dt;
      if (p.y > rows * (0.78 + 0.2 * ((p.ph * 7) % 1))) respawn(p);
      if (p.x < 0) p.x += cols;
      else if (p.x >= cols) p.x -= cols;
    }
    for (const p of parts.leaf) {
      p.y += p.vy * dt * (0.7 + 0.5 * Math.sin(t * 2 + p.ph));
      p.x += (Math.sin(t * 1.4 + p.ph) * 0.09 - 0.015) * rows * dt;
      if (p.y > rows * 0.97) respawn(p);
      if (p.x < -3) p.x = cols + 2;
    }
    for (const p of parts.petal) {
      p.y += p.vy * dt;
      p.x += Math.sin(t * 1.2 + p.ph) * rows * 0.06 * dt;
      if (p.y > rows * 0.97) respawn(p);
      if (p.x < -3) p.x = cols + 2;
    }
    for (const p of parts.mote) {
      p.x += Math.sin(t * 0.3 * p.sp + p.ph) * rows * 0.01 * dt;
      p.y += Math.cos(t * 0.25 * p.sp + p.ph) * rows * 0.008 * dt;
    }
  }

  /* ---------- per-frame drawing ---------- */
  function plot(x, y, r, g, b, a) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    const i = y * cols + x,
      j = i * 3;
    if (a > 0.5) fg[i] = 1;
    buf[j] += (r - buf[j]) * a;
    buf[j + 1] += (g - buf[j + 1]) * a;
    buf[j + 2] += (b - buf[j + 2]) * a;
  }
  function line(x0, y0, x1, y1, t, shade) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let k = 0; k <= n; k++) {
      const tw = (k + Math.floor(t)) % 3 === 0 ? 0.82 : 1;
      plot(
        x0 + ((x1 - x0) * k) / n,
        y0 + ((y1 - y0) * k) / n,
        206 * tw * shade,
        180 * tw * shade,
        120 * tw * shade,
        0.95
      );
    }
  }

  let swingDeg = 0;
  function drawScene(t) {
    const { trunkX, swingX, sunU, sunV } = geo;
    buf.set(bg);
    fg.fill(0);
    const tw = Math.floor(t * 2);
    // wood and crown
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      if (crownA[i]) {
        let k = 1;
        const h = hash(i, 0, tw);
        if (h > 0.975) k = 1.18;
        else if (h < 0.02) k = 0.82;
        buf[j] = crownC[j] * k;
        buf[j + 1] = crownC[j + 1] * k;
        buf[j + 2] = crownC[j + 2] * k;
        fg[i] = 1;
      } else if (woodA[i]) {
        buf[j] = woodC[j];
        buf[j + 1] = woodC[j + 1];
        buf[j + 2] = woodC[j + 2];
        fg[i] = 1;
      }
    }
    // fronds
    const amp = rows * 0.014,
      wind = 0.75 + 0.25 * Math.sin(t * 0.31) + 0.15 * Math.sin(t * 0.77 + 2);
    for (const s of strands) {
      for (let k = 0; k < s.L; k++) {
        const q = s.off + k * 5;
        const a = strandPix[q + 3];
        if (!a) continue;
        const f = k / s.L,
          sw = Math.sin(t * 0.9 + s.ph - k * 0.05 + s.x * 0.02) * amp * wind * (0.25 + 2.2 * f * f);
        const x = s.x + sw,
          y = s.y + k;
        plot(x, y, strandPix[q], strandPix[q + 1], strandPix[q + 2], a);
        const side = strandPix[q + 4];
        if (side)
          plot(x + side, y, strandPix[q] * 0.86, strandPix[q + 1] * 0.86, strandPix[q + 2] * 0.86, 0.85);
      }
    }
    // swing
    {
      const A0 = limbs[0],
        sPx = X(swingX);
      let pivotY = rows * 0.07,
        best = 1e9;
      for (const p of A0) {
        const d = Math.abs(p.x - sPx);
        if (d < best) {
          best = d;
          pivotY = p.y + p.r * 0.5;
        }
      }
      const half = rows * 0.045;
      drawSwing(
        t,
        sPx - half,
        pivotY,
        sPx + half,
        pivotY,
        sPx,
        rows * 0.665,
        half + 2.4,
        Math.max(1.8, rows * 0.013)
      );
    }
    // water: base + mirrored background (sky, mist, far shore) with wobble, ripples, glitter
    const hzY = Math.round(HZ * rows),
      grY = Math.round(GR * rows),
      sk = Math.floor(t * 6);
    for (let y = hzY; y < grY; y++) {
      const v = (y + 0.5) / rows,
        d = (v - HZ) / (GR - HZ),
        dy = y - hzY;
      const yr0 = hzY - 1 - dy * 0.95,
        band = Math.sin(dy * 0.9 + t * 1.1 + vn(3, y * 0.3) * 5);
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (fg[i]) continue;
        const u = (x + 0.5 - cols / 2) / rows,
          j = i * 3;
        const wob = Math.round(band * (0.5 + d * 2.2) + (vn(x * 0.16 + t * 0.3, y * 0.35) - 0.5) * 2.4);
        const yr = clamp(Math.round(yr0 + (vn(x * 0.1, y * 0.5 - t * 0.4) - 0.5) * 1.4), 0, hzY - 1);
        const rj = (yr * cols + clamp(x + wob, 0, cols - 1)) * 3;
        const rp = vn(x * 0.07 - t * 0.22, y * 0.85 + t * 0.1);
        R = bg[j];
        G = bg[j + 1];
        B = bg[j + 2];
        mix(bg[rj] * 0.8, bg[rj + 1] * 0.88, bg[rj + 2] * 0.94, (0.6 - d * 0.25) * (0.8 + 0.2 * rp));
        const k = 0.84 + 0.32 * rp;
        R *= k;
        G *= k;
        B *= k;
        if (rp < 0.28) {
          R *= 0.86;
          G *= 0.9;
          B *= 0.92;
        }
        const gl = Math.exp(-((u - sunU) ** 2) / (0.003 + 0.05 * d * d)) * SUN;
        mix(255, 248, 226, clamp(gl * rp ** 4 * 2.2));
        if (hash(x, y, sk + (x >> 3)) > 0.993 - gl * 0.12 || hash(x, y, sk) > 0.9975)
          mix(255, 255, 250, 0.92);
        if (P.snow > 0.5 && d > 0.8 && fbm(x * 0.2, y * 0.5) < (P.snow - 0.4) * 1.2) mix(216, 228, 238, 0.75);
        buf[j] = R;
        buf[j + 1] = G;
        buf[j + 2] = B;
      }
    }
    // a fish leaps now and then (not when the lake is wintry)
    if (P.snow < 0.4 && !reduced) drawFish(t, hzY, grY);
    // sunbeams from the upper left
    const rayK =
      (1 - clamp(P.snow * 1.4)) *
      (0.45 + 0.55 * P.leaf) *
      (W.summer + W.spring * 0.8 + W.autumn * 0.7 + W.winter * 0.2);
    if (rayK > 0.03) {
      const s120 = 120 / rows;
      for (let y = 0; y < grY + 4 && y < rows; y++) {
        const v = (y + 0.5) / rows;
        for (let x = 0; x < cols; x++) {
          const u = (x + 0.5 - cols / 2) / rows;
          const ray = vn((x * 0.8 - y * 0.6) * s120 * 0.07 + 5, t * 0.06);
          const fall = clamp(1.15 - Math.hypot(u - sunU, v - sunV) * 1.1);
          const a = ray * ray * ray * fall * rayK * 0.55;
          if (a < 0.01) continue;
          const j = (y * cols + x) * 3;
          buf[j] += (255 - buf[j]) * a;
          buf[j + 1] += (244 - buf[j + 1]) * a;
          buf[j + 2] += (210 - buf[j + 2]) * a;
        }
      }
    }
    finishFrame(t);
  }

  function finishFrame(t) {
    // particles
    for (const p of parts.mote) {
      const a = 0.5 + 0.5 * Math.sin(t * 2.3 + p.ph * 3);
      if (a > 0.4) plot(p.x, p.y, 255, 246, 200, a * 0.9);
    }
    for (const p of parts.snow) {
      plot(p.x, p.y, 242, 246, 252, 1);
      if (p.big) {
        plot(p.x + 1, p.y, 242, 246, 252, 0.8);
        plot(p.x, p.y + 1, 242, 246, 252, 0.6);
      }
    }
    for (const p of parts.leaf) {
      plot(p.x, p.y, p.c[0], p.c[1], p.c[2], 1);
      if (Math.sin(t * 5 + p.ph) > 0) plot(p.x + 1, p.y, p.c[0] * 0.8, p.c[1] * 0.8, p.c[2] * 0.8, 0.9);
    }
    for (const p of parts.petal) {
      plot(p.x, p.y, 244, 200, 214, 1);
      if (Math.sin(t * 4 + p.ph) > 0) plot(p.x + 1, p.y, 250, 230, 236, 0.8);
    }

    // snap to the palette (ordered dither) and collect bright dots for bloom
    const d = img.data,
      bd = bloomImg.data;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x,
          j = i * 3,
          o = i * 4,
          bay = BAYER[((y & 3) << 2) | (x & 3)];
        const gain = mode === 'art' ? 1.01 : 1.06,
          r = clamp(buf[j] * gain + bay, 0, 255) | 0,
          g = clamp(buf[j + 1] * gain + bay, 0, 255) | 0,
          b = clamp(buf[j + 2] * gain + bay, 0, 255) | 0;
        const k = paletteIndex(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
        const pr = PR[k],
          pg = PG[k],
          pb = PB[k];
        d[o] = pr;
        d[o + 1] = pg;
        d[o + 2] = pb;
        d[o + 3] = 255;
        const bt = mode === 'art' ? 228 : 168,
          lum = 0.3 * pr + 0.59 * pg + 0.11 * pb,
          bl = lum > bt ? (lum - bt) / (255 - bt) : 0;
        bd[o] = pr * bl;
        bd[o + 1] = pg * bl;
        bd[o + 2] = pb * bl;
        bd[o + 3] = 255;
      }
    octx.putImageData(img, 0, 0);
    bctx.putImageData(bloomImg, 0, 0);
  }

  function drawSwing(t, lx, ly, rx, ry, cx0, cy0, hw, ht) {
    // Keep the seat between the edges on narrow phones, even at peak deflection.
    const amplitude = clamp(cols / rows, 0.44, 1);
    const th = amplitude * (0.085 * Math.sin(t * 1.15) + 0.03 * Math.sin(t * 0.47 + 1));
    swingDeg = (th * 180) / Math.PI;
    const mx = (lx + rx) / 2,
      my = (ly + ry) / 2,
      cs = Math.cos(th),
      sn = Math.sin(th);
    const rot = (x, y) => [mx + (x - mx) * cs - (y - my) * sn, my + (x - mx) * sn + (y - my) * cs];
    const [ax, ay] = rot(lx, cy0),
      [bx, by] = rot(rx, cy0),
      [cx, cy] = rot(cx0, cy0);
    line(lx, ly, ax, ay, t * 3, 1);
    line(rx, ry, bx, by, t * 3, 0.86);
    const rad = Math.ceil(hw + ht + 1);
    for (let py = Math.floor(cy - rad); py <= Math.ceil(cy + rad); py++)
      for (let px = Math.floor(cx - rad); px <= Math.ceil(cx + rad); px++) {
        const dx = px - cx,
          dy = py - cy,
          lx2 = dx * cs + dy * sn,
          ly2 = -dx * sn + dy * cs;
        if (Math.abs(lx2) > hw || Math.abs(ly2) > ht) continue;
        const q = (ly2 + ht) / (2 * ht),
          grain = (vn(lx2 * 0.6 + 40, ly2 * 2) - 0.5) * 30;
        const c = q < 0.34 ? [214, 170, 108] : q > 0.7 ? [88, 60, 36] : [156, 110, 64];
        plot(px, py, c[0] + grain, c[1] + grain * 0.8, c[2] + grain * 0.5, 1);
        if (P.snow > 0.1 && q < 0.25 && hash(px, py, 41) < P.snow * 1.2) plot(px, py, 242, 246, 252, 1);
      }
  }

  function drawFish(t, hzY, grY) {
    const { halfW, trunkX } = geo;
    if (fish.start < 0) {
      if (t < fish.next) return;
      fish.start = t;
      fish.x = X(-halfW + 0.08 + Math.random() * (trunkX - 0.14 + halfW - 0.08));
      fish.y = lerp(hzY + 4, grY - 4, 0.25 + Math.random() * 0.6);
      fish.way = Math.random() < 0.5 ? -1 : 1;
    }
    const age = t - fish.start,
      T_LEAP = 1.1,
      span = rows * 0.07;
    const ring = (cx, cy, a0) => {
      const e = age - a0;
      if (e < 0 || e > 1.8) return;
      const rx = 1 + e * rows * 0.045,
        ry = rx * 0.28,
        al = 0.8 * (1 - e / 1.8);
      const n = Math.ceil(rx * 4);
      for (let k = 0; k < n; k++) {
        const an = (k / n) * 6.283;
        plot(cx + Math.cos(an) * rx, cy + Math.sin(an) * ry, 214, 238, 236, al);
      }
    };
    ring(fish.x, fish.y, 0);
    ring(fish.x + fish.way * span, fish.y, T_LEAP);
    if (age < T_LEAP) {
      const a = age / T_LEAP,
        fx = fish.x + fish.way * a * span,
        fy = fish.y - Math.sin(Math.PI * a) * rows * 0.065;
      const slope = Math.cos(Math.PI * a);
      for (let k = -1; k <= 1; k++)
        plot(
          fx + k * fish.way,
          fy + k * slope * 0.8 * -1,
          k === 1 ? 220 : 170,
          k === 1 ? 230 : 186,
          k === 1 ? 236 : 196,
          1
        );
      plot(fx, fy - 1, 70, 86, 96, 0.9);
      if (a < 0.25)
        for (let k = 0; k < 3; k++)
          plot(fish.x + (k - 1) * 1.5, fish.y - a * 16 * (1 + (k % 2)), 226, 244, 244, 0.8);
    }
    if (age > T_LEAP + 1.9) {
      fish.start = -1;
      fish.next = t + 4 + Math.random() * 6;
    }
  }

  function compose() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, dotsW, dotsH);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = embedded ? 0.23 : 1;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, dotsW, dotsH);
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = mode === 'art' ? 0.15 : 0.14;
    ctx.drawImage(off, 0, 0, dotsW, dotsH);
    tctx.imageSmoothingEnabled = true;
    tctx.clearRect(0, 0, tiny.width, tiny.height);
    tctx.drawImage(bloomC, 0, 0, tiny.width, tiny.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = mode === 'art' ? 0.11 : 0.45;
    ctx.drawImage(tiny, 0, 0, dotsW, dotsH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /* ---------- art renderer ---------- */
  function buildArt() {
    const screenA = cols / rows;
    let sw = 1,
      sh = 1,
      sx = 0,
      sy = 0;
    if (screenA < ART.aspect) {
      sw = screenA / ART.aspect;
      sx = clamp(ART.swing.cx - sw / 2, 0, 1 - sw);
    } else {
      // Keep the seat above the progress line, including short landscape.
      sh = ART.aspect / screenA;
      sy = clamp(ART.swing.cy - 0.71 * sh, 0, 1 - sh);
    }
    art.crop = { sx, sy, sw, sh };
    const c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    const cc = c.getContext('2d', { willReadFrequently: true });
    cc.imageSmoothingEnabled = true;
    cc.imageSmoothingQuality = 'high';
    const sample = (im) => {
      cc.clearRect(0, 0, cols, rows);
      cc.drawImage(
        im,
        sx * im.naturalWidth,
        sy * im.naturalHeight,
        sw * im.naturalWidth,
        sh * im.naturalHeight,
        0,
        0,
        cols,
        rows
      );
      return cc.getImageData(0, 0, cols, rows).data;
    };
    art.G = new Float32Array(N * 3);
    for (const [im, w] of art.imgs) {
      const d = sample(im);
      for (let i = 0; i < N; i++) {
        art.G[i * 3] += d[i * 4] * w;
        art.G[i * 3 + 1] += d[i * 4 + 1] * w;
        art.G[i * 3 + 2] += d[i * 4 + 2] * w;
      }
    }
    const m = sample(art.mask);
    art.water = new Float32Array(N);
    art.sway = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      art.water[i] = m[i * 4] / 255;
      art.sway[i] = m[i * 4 + 1] / 255;
    }

    // wildflowers in the foreground grass: many in spring, some in summer, a few dry ones in autumn, none under snow
    art.flowers = [];
    const dens = clamp(P.blossom + W.summer * 0.55 + W.autumn * 0.12) * (1 - clamp(P.snow * 3));
    const SPRING = [
      [248, 246, 236],
      [248, 214, 70],
      [240, 150, 182],
      [190, 162, 232],
    ];
    const SUMMER = [
      [248, 246, 236],
      [248, 214, 70],
      [222, 64, 44],
      [96, 128, 226],
    ];
    const DRY = [
      [206, 156, 70],
      [176, 120, 60],
    ];
    const fr = rng(2024);
    const tries = Math.round(((dens * cols * rows * 0.14) / 45) * 1.6);
    for (let k = 0; k < tries; k++) {
      const u = 0.02 + fr() * 0.74,
        v = 0.845 + fr() * 0.14;
      const [gx, gy] = toGrid(u, v);
      if (gx < 1 || gx > cols - 2 || gy < 1 || gy > rows - 3) continue;
      const pool = P.blossom > W.summer ? SPRING : W.autumn > 0.5 ? DRY : SUMMER;
      art.flowers.push({
        x: gx,
        y: gy,
        c: pool[Math.floor(fr() * pool.length)],
        big: v > 0.925 && fr() < 0.7,
        ph: fr() * 6.3,
      });
    }
  }
  const toGrid = (u, v) => [
    ((u - art.crop.sx) / art.crop.sw) * cols,
    ((v - art.crop.sy) / art.crop.sh) * rows,
  ];
  function drawArt(t) {
    const pixels = art.G,
      Wm = art.water,
      Sm = art.sway,
      sk = Math.floor(t * 6);
    const swayAmp = Math.max(0.8, rows * 0.008),
      wind = 0.75 + 0.25 * Math.sin(t * 0.31) + 0.15 * Math.sin(t * 0.77 + 2);
    fg.fill(0);
    for (let y = 0; y < rows; y++) {
      const band = Math.sin(y * 0.9 + t * 1.1 + vn(3, y * 0.3) * 5),
        depth = clamp(y / (rows * 0.55));
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x,
          sw = Sm[i],
          wa = Wm[i];
        let dx = 0;
        if (sw > 0.05) dx += Math.sin(t * 0.9 + y * 0.09 + x * 0.035) * swayAmp * wind * sw * (0.3 + depth);
        if (wa > 0.05) dx += (band * 0.7 + (vn(x * 0.15 + t * 0.3, y * 0.4) - 0.5) * 1.8) * wa;
        let fx = x + dx;
        fx = fx < 0 ? 0 : fx > cols - 1.001 ? cols - 1.001 : fx;
        const x0 = fx | 0,
          f = fx - x0,
          j0 = (y * cols + x0) * 3,
          j1 = j0 + 3;
        R = pixels[j0] + (pixels[j1] - pixels[j0]) * f;
        G = pixels[j0 + 1] + (pixels[j1 + 1] - pixels[j0 + 1]) * f;
        B = pixels[j0 + 2] + (pixels[j1 + 2] - pixels[j0 + 2]) * f;
        if (wa > 0.05) {
          const rp = vn(x * 0.07 - t * 0.22, y * 0.85 + t * 0.1),
            k = 1 + (rp - 0.5) * 0.3 * wa;
          R *= k;
          G *= k;
          B *= k;
          const lum = 0.3 * R + 0.59 * G + 0.11 * B;
          if ((lum > 185 && hash(x, y, sk + (x >> 3)) > 0.9) || hash(x, y, sk) > 0.9975) {
            R += (255 - R) * 0.9 * wa;
            G += (255 - G) * 0.9 * wa;
            B += (250 - B) * 0.9 * wa;
          }
        }
        const j = i * 3;
        buf[j] = R;
        buf[j + 1] = G;
        buf[j + 2] = B;
      }
    }
    for (const f of art.flowers) {
      const sw = Math.sin(t * 1.3 + f.ph) * (f.big ? 0.7 : 0.4),
        c = f.c;
      plot(f.x, f.y + 1, 46, 92, 30, 0.9);
      if (f.big) {
        plot(f.x, f.y + 2, 40, 80, 26, 0.9);
        plot(f.x + sw - 1, f.y, c[0], c[1], c[2], 1);
        plot(f.x + sw + 1, f.y, c[0], c[1], c[2], 1);
        plot(f.x + sw, f.y - 1, c[0], c[1], c[2], 1);
        plot(f.x + sw, f.y, 250, 222, 90, 1);
      } else plot(f.x + sw, f.y, c[0], c[1], c[2], 1);
    }
    const S = ART.swing,
      [lx, ly] = toGrid(S.lx, S.ly),
      [rx, ry] = toGrid(S.rx, S.ry),
      [cx, cy] = toGrid(S.cx, S.cy);
    const hw = (S.hw / art.crop.sw) * cols,
      ht = Math.max(1.2, (S.ht / art.crop.sh) * rows);
    drawSwing(t, lx, ly, rx, ry, cx, cy, hw, ht);
    finishFrame(t);
  }

  /* ---------- scene lifetime ---------- */
  const frameMs = embedded ? 39 : matchMedia('(pointer:coarse)').matches ? 32 : 15;
  let elapsed = 0,
    deadline = 0;
  const onDesk = () =>
    !embedded || (document.body.dataset.entry === 'home' && !document.body.dataset.entryTarget);
  const pendingImages = new Set();
  let raf = 0,
    resizeTimer = 0,
    artTimer = 0,
    stopped = false,
    startedAt = 0,
    last = 0;
  const unavailable = () =>
    stopped || !loader.isConnected || document.documentElement.hasAttribute('data-entry-recovery');

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(resizeTimer);
    clearTimeout(artTimer);
    releaseRequests();
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', resume);
    motion.removeEventListener('change', resume);
    window.removeEventListener('portfolio:entryintent', resume);
    window.removeEventListener('portfolio:entrysettled', resume);
    trigger?.removeEventListener('pointerenter', resume);
    trigger?.removeEventListener('focus', resume);
    if (window.portfolioLoaderScene?.stop === stop) delete window.portfolioLoaderScene;
    canvas.remove();
    for (const surface of [canvas, off, bloomC, tiny, tile]) surface.width = surface.height = 0;
  }

  function paint(ts) {
    if (unavailable()) return stop();
    raf = 0;
    if (document.hidden || !onDesk()) return;
    const moving = !reduced && (!embedded || ts < deadline);
    if (moving) raf = requestAnimationFrame(paint);
    if (last && ts - last < frameMs) return;
    const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
    last = ts;
    if (moving) elapsed += dt;
    const t = reduced ? 3.2 : 2 + elapsed;
    if (moving) stepParticles(dt, t);
    if (mode === 'art') drawArt(t);
    else drawScene(t);
    compose();
    if (!canvas.dataset.on) canvas.dataset.on = 'true';
  }

  function resume() {
    cancelAnimationFrame(raf);
    raf = 0;
    reduced = !motion.matches || (embedded && !!navigator.connection?.saveData);
    deadline = performance.now() + 4000;
    last = 0;
    if (startedAt) paint(performance.now());
  }
  function start() {
    if (unavailable()) return stop();
    if (loader.dataset.ready) return;
    build();
    startedAt = performance.now();
    resume();
  }
  function resize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (unavailable()) return stop();
      if (!startedAt || loader.dataset.ready) return;
      build();
      resume();
    }, 120);
  }

  function releaseRequests() {
    for (const image of pendingImages) {
      image.onload = image.onerror = null;
      image.removeAttribute('src');
    }
    pendingImages.clear();
  }
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      pendingImages.add(image);
      image.decoding = 'async';
      if (embedded) image.fetchPriority = 'low';
      image.onload = () => {
        pendingImages.delete(image);
        resolve(image);
      };
      image.onerror = () => {
        pendingImages.delete(image);
        reject(new Error('Scene image unavailable'));
      };
      image.src = url;
    });
  }
  function useProcedural() {
    if (stopped || mode !== 'art' || art.ready) return;
    clearTimeout(artTimer);
    releaseRequests();
    mode = 'code';
    start();
  }
  const blend = artPair(day);
  if (embedded && navigator.connection?.saveData) mode = 'code';
  function loadArt() {
    artTimer = setTimeout(useProcedural, 1250);
    const requests = blend.map(([name]) =>
      loadImage((embedded ? '/assets/studio/' : ART.base) + name + '.webp')
    );
    requests.push(loadImage(ART.base + 'mask.png'));
    Promise.all(requests).then((images) => {
      if (unavailable() || mode !== 'art') return;
      clearTimeout(artTimer);
      art.mask = images.pop();
      art.imgs = images.map((image, index) => [image, blend[index][1]]);
      art.ready = true;
      start();
    }, useProcedural);
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', resume);
  motion.addEventListener('change', resume);
  if (embedded) {
    window.addEventListener('portfolio:entryintent', resume);
    window.addEventListener('portfolio:entrysettled', resume);
    trigger?.addEventListener('pointerenter', resume);
    trigger?.addEventListener('focus', resume);
  }
  window.portfolioLoaderScene = Object.freeze({
    mode: () => mode,
    season: seasonName,
    day,
    params: Object.freeze({ ...P }),
    blend,
    stop,
    getState: () => ({
      cols,
      rows,
      swing: swingDeg,
      strands: strands.length,
      ready: !!startedAt && !stopped,
      animating: !!raf,
      embedded,
    }),
  });
  if (mode === 'art') loadArt();
  else start();
})();

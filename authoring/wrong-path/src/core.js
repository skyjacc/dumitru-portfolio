const stage = document.getElementById("stage");
const canvas = document.getElementById("world");
const action = document.getElementById("action");
const toggle = document.getElementById("hold");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const contrast = matchMedia("(forced-colors: active)");
const { sin, cos, abs, min, max, exp, round, floor, ceil, sqrt, pow, PI } = Math;
const TAU = 2 * PI;
const period = 24;
const theme = document.documentElement.dataset.scene;
const paper = theme === "Whiteout",
  lake = theme === "Lake";
const bg = paper ? 0xffe4edf1 : 0xff080808;
const clamp = (t) => max(0, min(1, t));
const mix = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - floor(x);
const sq = (x) => x * x;
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const bell = (x) => exp(-x * x);
function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}
function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = max(1, round(w));
  c.height = max(1, round(h));
  return c;
}
const random = rng(71201);
const table = Float32Array.from({ length: 256 * 256 }, () => random());
function noise(x, y) {
  let a = floor(x),
    b = floor(y);
  let s = x - a,
    t = y - b;
  s = s * s * (3 - 2 * s);
  t = t * t * (3 - 2 * t);
  const y0 = (b & 255) * 256,
    y1 = ((b + 1) & 255) * 256,
    x0 = a & 255,
    x1 = (a + 1) & 255;
  return mix(mix(table[y0 + x0], table[y0 + x1], s), mix(table[y1 + x0], table[y1 + x1], s), t);
}
const fbm = (x, y) =>
  0.54 * noise(x, y) +
  0.26 * noise(2.07 * x + 14, 2.1 * y + 14) +
  0.13 * noise(4.12 * x + 15, 4.52 * y + 55) +
  0.07 * noise(x * 8.15, y * 9.36);

const tones = paper
  ? [
      // sky, pines, bone, poppy, copper, ember, moonlight, bark, moss, far shore
      [84, 82, 74],
      [16, 21, 17],
      [23, 19, 17],
      [170, 36, 22],
      [160, 64, 31],
      [163, 43, 20],
      [37, 32, 28],
      [64, 52, 43],
      [46, 45, 34],
      [97, 95, 85],
      [127, 23, 11],
      [53, 48, 44],
      [140, 28, 12],
      [25, 23, 20],
      [85, 87, 82],
      [167, 37, 12],
    ]
  : lake
    ? [
        // sky, pines, bone, poppy, copper, ember, moonlight, bark, moss, far shore
        [168, 183, 193],
        [105, 123, 128],
        [255, 243, 216],
        [255, 72, 41],
        [255, 145, 86],
        [196, 59, 38],
        [245, 226, 194],
        [188, 145, 109],
        [178, 169, 135],
        [143, 143, 158],
        [255, 201, 136],
        [221, 191, 169],
        [214, 90, 54],
        [245, 247, 246],
        [147, 171, 179],
        [255, 104, 68],
      ]
    : [
        // sky, pines, bone, poppy, copper, ember, moonlight, bark, moss, far shore
        [213, 207, 194],
        [120, 138, 129],
        [255, 249, 230],
        [254, 75, 47],
        [252, 144, 82],
        [146, 64, 43],
        [245, 224, 190],
        [178, 142, 100],
        [168, 146, 101],
        [149, 158, 168],
        [255, 201, 136],
        [221, 191, 169],
        [214, 90, 54],
        [245, 247, 246],
        [147, 171, 179],
        [255, 104, 68],
      ];
// Brightness, ink family and the printable ASCII code fit in one integer.
// A mark (bit 17) is a free stroke without the faint tone underneath a cell.
const glyphs = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32));
const ramps = [
  " .,.:;:i!+r/xjtcoazuvxnw068&8#@",
  " ._.,-~--=~:=+===~+=z=#x%==+8#",
  " .,;+!iotcvvrs#xox4XS0OH8MK%@@",
  " .:,;jx/\\+ilrxt|o=wdYVhAEOW#@",
  " .,:/;t/\\!)|(YvijtlTAVhnY%M@@",
  ' .,;,:"~r~+=#%X',
];
const idx = (s) => s.charCodeAt(0) - 32;
const bank = ramps.map((z) => Uint8Array.from(z, idx));
function tile(c, v, g) {
  return (((c << 6) + max(0, min(63, round(63 * v)))) << 7) | g;
}
function drawCode(c, v, ch) {
  return tile(c, v, idx(ch)) | (1 << 17);
}
function density(c, v, k = 0, rnd = 0.5) {
  if (v < 0.009) return 0;
  const row = bank[k],
    z = clamp(v);
  const f = clamp(0.06 + 0.86 * sqrt(z) + 0.25 * (rnd - 0.5));
  return tile(
    c,
    min(1, 0.012 + 0.99 * z + 0.205 * z * (1 - z)),
    row[max(1, round(f * (row.length - 1)))],
  );
}
// Supersample a single row of type. Small screens keep the same proportions
// and type weight regardless of the browser's minimum text size.
function makeFont(cw, ch) {
  const aa = cw < 6 ? 4 : 2;
  const gw = cw * aa,
    gh = ch * aa;
  const atlas = surface(gw * glyphs.length, gh);
  const ctx = atlas.getContext("2d", { willReadFrequently: true });
  const size = min(gh * 1.14, gw * 1.89);
  ctx.font = "bold " + size + 'px Consolas, Menlo, "Liberation Mono", monospace';
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cap = ctx.measureText("M").actualBoundingBoxAscent || size * 0.7;
  for (let j = 0; j < glyphs.length; j++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(j * gw, 0, gw, gh);
    ctx.clip();
    ctx.fillText(glyphs[j], (j + 0.5) * gw, gh * 0.441 + cap * 0.5, gw * 1.055);
    ctx.restore();
  }
  const pix = ctx.getImageData(0, 0, atlas.width, gh).data;
  return glyphs.map((_, j) => {
    const data = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        let total = 0;
        for (let dy = 0; dy < aa; dy++)
          for (let dx = 0; dx < aa; dx++)
            total += pix[((y * aa + dy) * atlas.width + j * gw + x * aa + dx) * 4 + 3];
        data[y * cw + x] = min(255, round((total * 1.19) / (aa * aa)));
      }
    return data;
  });
}
const palette = new Uint32Array(tones.length * 256);
function resetPalette(newTones) {
  for (let t = 0; t < newTones.length; t++)
    for (let level = 0; level < 256; level++) {
      const rgb = newTones[t],
        u = level / 255;
      const r = round(mix(bg & 255, rgb[0], u)),
        g = round(mix((bg >> 8) & 255, rgb[1], u)),
        b = round(mix((bg >> 16) & 255, rgb[2], u));
      palette[(t << 8) + level] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
}
resetPalette(tones);
function makeGrid(w, h, dpr) {
  const tall = w / h < 0.82,
    short = h < 455;
  const demo = embedded;
  // On a phone the common 3x backing store is several million pixels.
  // Reserve pixels for the foreground lettering, cap scene work on tablets.
  const scale = min(demo ? 1.5 : 2, max(1, dpr), sqrt((demo ? 960000 : 2760000) / (w * h)));
  const charWidth = short
    ? max(2.28, min(3.43, h / 118))
    : tall
      ? max(2.28, min(3.92, w / 164))
      : max(2.76, min(5.4, max(w / 396, h / 226)));
  const cw = max(3, round(charWidth * scale)),
    ch = max(4, round(cw * 1.38));
  const C = ceil((w * scale) / cw),
    R = ceil((h * scale) / ch),
    W = C * cw,
    H = R * ch;
  canvas.width = min(W, ceil(w * scale));
  canvas.height = min(H, ceil(h * scale));
  canvas.style.width = canvas.width / scale + "px";
  canvas.style.height = canvas.height / scale + "px";
  // Preserve the character strokes when a high-density screen scales them.
  canvas.classList.toggle("sharp", scale >= 1.45 && dpr >= scale * 1.35);
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  const image = ctx.createImageData(W, H),
    pix = new Uint32Array(image.data.buffer);
  const actualX = cw / scale,
    actualY = ch / scale;
  const atlas = makeFont(cw, ch);
  const N = C * R,
    cells = new Uint32Array(N),
    old = new Uint32Array(N).fill(0xffffffff);
  const offsets = Int32Array.from({ length: N }, (_, i) => floor(i / C) * W * ch + (i % C) * cw);
  const painted = new Array(1 << 18),
    recorded = [],
    n = cw * ch;
  const material = new Uint8Array(N),
    relief = new Float32Array(N);
  const frost = new Float32Array(N);
  const snowRamp = new Uint32Array(64 * n);
  function paperStock() {
    const bank = paper ? ".-_=+#" : ".,;*xX#@";
    for (let i = 0; i < 64; i++) {
      const level = i / 63;
      const mask = atlas[idx(bank[round(level * (bank.length - 1))])];
      for (let p = 0; p < n; p++) {
        const m = mask[p] / 255,
          lvl = paper ? 1 - level * 0.142 - m * 0.13 : 0.093 + 0.473 * level + 0.354 * m;
        const r = paper ? round(255 * lvl) : round(196 * lvl);
        const g = paper ? round(254 * lvl) : round(219 * lvl);
        const b = paper ? round(251 * lvl) : round(245 * lvl);
        snowRamp[i * n + p] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    }
  }
  paperStock();
  function invalidate() {
    for (let j = 0; j < recorded.length; j++) painted[recorded[j]] = undefined;
    recorded.length = 0;
    old.fill(0xffffffff);
  }
  // Collect fixed details only while building a layout. Reading the sprite
  // once avoids compositing millions of transparent pixels on every frame.
  let print = null,
    over = null,
    marked = null,
    rime = null,
    upper = null;
  function upperEdge(draw) {
    if (!upper) upper = surface(W, H);
    const g = upper.getContext("2d", { willReadFrequently: true });
    g.save();
    g.scale(scale, scale);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    draw(g);
    g.restore();
  }
  function fix(draw) {
    if (!print) print = surface(W, H);
    draw(print.getContext("2d", { willReadFrequently: true }));
  }
  function seal() {
    if (!print) return;
    const g = print.getContext("2d", { willReadFrequently: true });
    over = g.getImageData(0, 0, W, H).data;
    marked = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      let k = offsets[i];
      scan: for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++)
          if (over[4 * (k + x) + 3] !== 0) {
            marked[i] = 1;
            break scan;
          }
        k += W;
      }
    }
    // Snow catches the exposed tops of needles, grass and the jetty piles.
    // Cache these edges at layout time, leaving the wood and bark visible.
    rime = new Uint8Array(W * H);
    const step = W * max(1, round(scale * 1.35));
    for (let px = step; px < W * H; px++) {
      let edge = over[px * 4 + 3] - over[(px - step) * 4 + 3];
      if (edge <= 64) continue;
      const shade = table[(px * 119 + (px % W | 0) * 7) & 65535];
      rime[px] = round(edge * (0.18 + 0.8 * shade));
    }
    if (upper) {
      const frost = upper.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
      for (let p = 0; p < rime.length; p++) {
        const ink = frost[p * 4 + 3];
        if (ink > 0) {
          rime[p] = max(rime[p], ink);
          marked[floor(p / W / ch) * C + floor((p % W) / cw)] = 1;
        }
      }
      upper.width = 1;
      upper = null;
    }
    print.width = 1;
    print = null;
  }
  // Static glyphs are tinted just once. The ink sits on a soft underprint,
  // preventing dark stripes from running through the illuminated regions.
  function colorTile(code) {
    const mask = atlas[code & 127],
      rgb = ((code >> 13) & 15) << 8,
      light = ((code >> 7) & 63) / 63;
    const image = new Uint32Array(n);
    const c = rgb >>> 8;
    const tint =
      code >> 17 ? 0 : c === 2 || c === 3 || c === 4 || c === 15 ? 0.32 : paper ? 0.168 : 0.243;
    const fill = 255 * tint * light;
    const edge = (1 - tint) * min(1.11, light * 1.17);
    for (let j = 0; j < n; j++) image[j] = palette[rgb + min(255, round(fill + mask[j] * edge))];
    painted[code] = image;
    recorded.push(code);
    return image;
  }
  let lakeIce = null;
  const mixStamp = new Uint32Array(n);
  function flush() {
    let changed = 0;
    const cap = (season.snow * 0.948) / 255;
    const chill = season.snow * (paper ? 0.52 : 0.64);
    const green = season.greenery * (paper ? 0.31 : 0.5);
    for (let i = 0; i < N; i++) {
      const code = cells[i];
      if (code === old[i]) continue;
      let stamp = painted[code] || colorTile(code);
      if (lakeIce && lakeIce.cover[i] > 0.0001) {
        const sheet = lakeIce.plate[i],
          solid = painted[sheet] || colorTile(sheet);
        stamp = lakeIce.imprint(i, stamp, solid, offsets[i]);
      }
      if (frost[i] > 0.001) {
        const t = frost[i],
          level = floor(t),
          patch = t - level;
        const value = ((code >> 7) & 63) / 63;
        // Keep dark plank joints and the bright snow on exposed ridges.
        const amount = material[i] === 6 ? patch * smooth(0.05, 0.423, value) : patch;
        let q = level * n;
        for (let k = 0; k < n; k++) {
          const c = stamp[k],
            snow = snowRamp[q++];
          const r = round(mix(c & 255, snow & 255, amount));
          const g = round(mix((c >> 8) & 255, (snow >> 8) & 255, amount));
          const b = round(mix((c >> 16) & 255, (snow >> 16) & 255, amount));
          mixStamp[k] = 0xff000000 | (b << 16) | (g << 8) | r;
        }
        stamp = mixStamp;
      }
      let pos = offsets[i],
        j = 0;
      if (marked && marked[i]) {
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const n = (pos + x) * 4,
              a = over[n + 3],
              color = stamp[j++];
            const edge = cap * rime[pos + x];
            if (a === 0 && edge === 0) {
              pix[pos + x] = color;
              continue;
            }
            const f = 1 - a / 255,
              tint =
                material[i] === 1 ||
                (material[i] === 5 &&
                  pos > W * H * 0.796 &&
                  (pos % W < W * 0.247 || pos % W > W * 0.917));
            const blue = tint ? chill : 0.21 * chill;
            const leaf = tint ? green : 0;
            const r = round(
              mix(mix(over[n] * (1 - blue * 0.24 - leaf * 0.6), color & 255, f), 213, edge),
            );
            const g = round(
              mix(mix(min(255, over[n + 1] * (1 + leaf * 0.23)), (color >> 8) & 255, f), 228, edge),
            );
            const b = round(
              mix(
                mix(min(255, over[n + 2] + over[n + 1] * blue * 0.81), (color >> 16) & 255, f),
                247,
                edge,
              ),
            );
            pix[pos + x] = 0xff000000 | (b << 16) | (g << 8) | r;
          }
          pos += W;
        }
      } else {
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) pix[pos + x] = stamp[j++];
          pos += W;
        }
      }
      old[i] = code;
      changed++;
    }
    ctx.putImageData(image, 0, 0);
    return changed;
  }
  function put(x, y, code) {
    x = round(x);
    y = round(y);
    if (x >= 0 && y >= 0 && x < C && y < R) cells[y * C + x] = code;
  }
  return {
    ctx,
    flush,
    fix,
    upperEdge,
    seal,
    get ice() {
      return lakeIce;
    },
    set ice(field) {
      lakeIce = field;
    },
    cells,
    material,
    relief,
    frost,
    invalidate,
    demo,
    put,
    cols: C,
    rows: R,
    width: w,
    height: h,
    sx: actualX,
    sy: actualY,
    W,
    H,
    cw,
    ch,
    tall,
    short,
    scale,
  };
}

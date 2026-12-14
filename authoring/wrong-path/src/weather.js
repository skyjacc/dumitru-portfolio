const settings = new URLSearchParams(location.search);
const embedded = settings.has("study") && window.parent !== window;
const initialTime = yearCycle.fromQuery(location.search);
let season = yearCycle.climate(initialTime.day, initialTime.hour, initialTime.classic);
// Wood, rock, grasses and paper take a different wash. Colour is mixed in
// small palette tables; only the affected cells need repainting afterwards.
function seasonalInks(s) {
  const daylight = s.daylight,
    ice = s.snow,
    sun = s.summer,
    leaf = s.greenery,
    fall = s.autumn;
  const colors = tones.map((c) => c.slice());
  const wash = (ids, color, amount) => {
    for (let id of ids) colors[id] = colors[id].map((v, n) => mix(v, color[n], clamp(amount)));
  };
  if (!s.classic) {
    if (paper) {
      wash([0, 9, 14], [95, 121, 147], 0.37 + 0.53 * ice);
      wash([7, 8, 1], [77, 103, 54], 0.78 * leaf);
      wash([1, 7, 8], [133, 65, 21], 0.78 * fall + 0.4 * s.late);
      wash([0, 9, 7], [139, 76, 45], 0.47 * s.edge);
      wash([0, 1, 7, 8, 9], [41, 56, 89], (1 - daylight) * 0.44);
      wash([1, 7, 8], [61, 83, 112], ice * 0.84);
    } else {
      wash([0, 9, 14], [156, 199, 227], 0.43 * daylight + 0.13 * s.spring + 0.12 * s.early);
      wash([0, 9, 14], [255, 164, 88], 0.69 * s.edge);
      wash([0, 9, 14], [190, 215, 243], 0.67 * ice);
      wash(lake ? [1] : [1, 7, 8], [111, 160, 91], 0.92 * leaf);
      wash(lake ? [1] : [1, 8], [143, 168, 122], 0.46 * s.buds);
      wash(lake ? [1] : [1, 7, 8], [236, 121, 46], 0.85 * fall + 0.36 * s.late);
      wash([1, 7, 8], [192, 207, 229], 0.97 * ice);
      wash([6, 10, 11], [222, 236, 255], 0.71 * ice);
      wash([10, 6], [255, 221, 132], 0.59 * daylight * sun);
      wash([6, 10, 11], [224, 231, 247], 0.41 * s.early);
      wash([0, 9], [244, 212, 145], 0.32 * sun * daylight + 0.24 * fall);
      if (lake) {
        wash([0, 9, 14], [160, 200, 235], 0.56 * s.ice);
        wash([13], [197, 228, 255], 0.74 * s.ice);
        wash([3, 5, 12, 15], [255, 213, 94], daylight * 0.94);
        wash([4], [255, 244, 170], daylight);
        wash([3, 5, 12, 15, 4], [178, 206, 254], 0.87 * ice);
        wash([3, 5, 12, 15], [244, 133, 66], s.edge * 0.6);
      }
    }
  }
  resetPalette(colors);
}
// Per-cell melt times are fixed to the landscape. No random scattering when
// the date changes. Road and pier warm up more quickly than sheltered banks.
function snowfield(G) {
  const { rows: R, cols: C, material, frost, relief } = G;
  const seed = rng(41302),
    N = R * C;
  const order = new Float32Array(N),
    power = new Float32Array(N),
    ink = new Uint8Array(N);
  const candidates = [];
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x,
        land = material[i],
        u = (x + 0.5) / C,
        v = (y + 0.5) / R;
      if (land === 0 || land === 4 || land === 7) continue;
      const fleck = seed(),
        coarse = fbm(8.7 * u + 4, 15.2 * v),
        detail = noise(45 * u, 55 * v);
      let level = 0.65 * coarse + 0.16 * detail + 0.19 * fleck;
      let threshold = 0.06 + 0.98 * (level - 0.11),
        value = 0.35 + 0.44 * detail + 0.15 * fleck,
        density = 0.72;
      if (land === 1) {
        const toward = sin(u * 7.7 + v * 1.9);
        threshold = 0.045 + 0.99 * (level - 0.141) + 0.057 * toward;
        const drift = 0.15 * (coarse - 0.5) + 0.17 * (detail - 0.5) + 0.08 * (fleck - 0.5);
        density = clamp((paper ? 0.45 : 0.565) + 0.23 * relief[i] + drift + 0.063 * toward);
        value = paper
          ? 0.69 - 0.42 * detail
          : 0.45 + 0.29 * detail + 0.24 * relief[i] - 0.16 * (v - 0.58) + 0.089 * fleck;
      }
      if (land === 2) {
        threshold = 0.42 + level * 0.85;
        density = paper ? 0.04 : 0.13;
        value = paper ? 0.62 : 0.87;
      }
      if (land === 3) {
        const treeline = lake ? 0.47 : 0.495;
        threshold = 0.16 + level * 0.76 + 0.24 * smooth(0.28, treeline, v);
        density = (paper ? 0.205 : lake ? 0.2 : 0.237) * (0.76 + 0.41 * detail);
        value = 0.19 + 0.32 * detail + 0.12 * fleck;
      }
      if (land === 5) {
        const shore = abs(u - 0.51) * 2;
        const dust = fbm(u * 6.58 + 1.57 * v, 92 * v + sin(u * 14 + v) * 1.44);
        threshold =
          1.11 -
          0.35 * shore +
          0.81 * (level - 0.47) +
          0.104 * sin(43 * v + 4 * coarse) -
          0.154 * (v - 0.53) +
          0.43 * (0.53 - dust);
        density = 0.108 + 0.42 * dust + 0.037 * detail;
        value = 0.454 + 0.33 * detail + 0.12 * fleck;
      }
      if (land === 6) {
        threshold = 0.037 + 0.633 * level + 0.327 * relief[i];
        density = 0.115 + 0.535 * (1 - relief[i]) + 0.315 * (coarse - 0.5) + 0.116 * (detail - 0.5);
        value = 0.51 + 0.26 * detail;
      }
      order[i] = max(0.009, threshold - 0.038);
      ink[i] = round(clamp(value) * 63);
      power[i] = clamp(density);
      candidates.push(i);
    }
  const field = Uint32Array.from(candidates);
  function update(s) {
    if (s.snow < 0.0001) {
      frost.fill(0);
      return;
    }
    for (let j = 0; j < field.length; j++) {
      const i = field[j],
        amount = power[i] * smooth(order[i] - 0.16, order[i] + 0.14, s.snow) * smooth(0, 0.19, s.snow);
      const onGround = material[i] === 5 ? amount * smooth(0.28, 0.92, G.ice.cover[i]) : amount;
      frost[i] = onGround > 0.001 ? ink[i] + min(0.964, onGround) : 0;
    }
  }
  return { update };
}
function groundFlowers(G) {
  const { ctx, width: w, height: h, scale, tall, short } = G;
  const seed = rng(lake ? 812393 : 43813),
    patches = [];
  const types = [
    ["        ", "  .+:.  ", " +#M#+  ", "  YVY   ", "    |   "],
    ["  .+..  ", " .#@W#  ", "/MW#@M\\ ", " \\|#/   ", "  |     "],
    ["   /\\   ", ". /#W\\ .", "\\W#WWMM/", " +#MW#  ", "   V    "],
    [" /M\\ .  ", "/#@#MM+ ", " VWMXW/ ", "   Y    ", "   !    "],
  ];
  const plant = (color, d, style, lean, stem, petalType) => {
    const resolution = min(3, max(1.7, scale * 1.33));
    const grid = layer(d * 2.7, d + stem + 3, resolution),
      p = grid.pen;
    const x = d * 1.32,
      y = d * 0.57;
    const pitch = d / 7.6,
      root = x + lean * d;
    p.fillStyle = paper ? "#566932" : "#829958";
    const n = ceil(stem / max(0.69, pitch * 0.68));
    p.font = "bold " + max(1.3, pitch * 1.64) + "px Consolas, monospace";
    for (let k = 0; k <= n; k++) {
      let f = k / n;
      let a = mix(x, root, smooth(0, 1, f)),
        b = y + stem * f;
      p.fillText(abs(lean) < 0.15 ? "|" : lean > 0 ? "\\" : "/", a, b, pitch * 1.24);
      if (f > 0.53 && f < 0.83) {
        const q = (0.83 - f) * 2;
        p.fillText("/", a + d * q, b, pitch * 1.58);
        p.fillText("\\", a - d * q * 0.64, b + pitch * 1.8, pitch * 1.57);
      }
    }
    const lines = types[style];
    p.font = "bold " + pitch * 2.14 + "px Consolas, monospace";
    for (let row = 0; row < lines.length; row++)
      for (let col = 0; col < lines[row].length; col++) {
        let ch = lines[row][col];
        if (ch === " ") continue;
        let cx = x + (col - 3.5) * pitch,
          cy = y + (row - 2.7) * pitch;
        p.fillStyle = row === 4 ? "#779052" : ch === "@" ? "#ffbf68" : color;
        if (paper && petalType === 0 && row !== 4) {
          p.lineWidth = 0.42;
          p.strokeStyle = "#555986";
          p.strokeText(ch, cx, cy, pitch * 1.27);
        }
        p.fillText(ch, cx, cy, pitch * 1.27);
      }
    return { ...grid, x: root, y: y + stem };
  };
  const catalog = new Map();
  function add(u, v, type, threshold, amp) {
    const col = min(G.cols - 1, floor(u * G.cols)),
      row = min(G.rows - 1, floor(v * G.rows));
    const i = col + row * G.cols;
    const st = G.material[i];
    if (lake ? st !== 5 || u > 0.308 || v < 0.78 : st !== 1) return;
    if ((!lake && abs(u - 0.751) < 0.061) || (lake && abs(u - 0.227) < 0.039)) return;
    const d = max(
      3.2,
      min(tall ? w * 0.061 : h * 0.042, amp * (0.58 + 1.79 * (v - 0.65)) * min(w * 0.042, h * 0.029)),
    );
    const color =
      type === 0
        ? paper
          ? "#916fc1"
          : seed() < 0.4
            ? "#d1b3fe"
            : "#fff9e6"
        : type === 1
          ? seed() < 0.59
            ? "#ff9b9d"
            : "#fff4d8"
          : "#f6ce59";
    const length = 15 * (1.28 + seed() * 1.69),
      style = floor(seed() * 4),
      lean = (seed() - 0.5) * 0.81;
    const key = color + style;
    if (!catalog.has(key)) catalog.set(key, plant(color, 15, style, lean, length, type));
    const art = catalog.get(key);
    patches.push({
      x: u * w,
      y: v * h,
      type,
      i,
      threshold,
      art,
      sz: d / 15,
      phase: seed() * TAU + u * 6,
    });
  }
  const first = lake
    ? [
        [0.066, 0.892],
        [0.136, 0.962],
        [0.191, 0.936],
      ]
    : [
        [0.116, 0.901],
        [0.868, 0.904],
        [0.654, 0.863],
        [0.908, 0.977],
        [0.061, 0.958],
        [0.169, 0.946],
      ];
  first.forEach(([u, v], k) => add(u, v, 0, 0.008 + k * 0.052, 1.27 - 0.057 * k));
  const n = lake ? (tall ? 27 : 49) : tall ? 51 : 115;
  for (let j = 0; j < n; j++) {
    const u = lake ? 0.282 * seed() : seed(),
      v = (lake ? 0.791 : 0.626) + (lake ? 0.221 : 0.387) * seed();
    const pick = seed();
    let type = pick < 0.32 ? 0 : pick < 0.74 ? 1 : 2;
    if (paper && type === 2) continue;
    add(u, v, type, 0.024 + seed() * 0.8, 0.43 + seed() * 0.61);
  }
  patches.sort((a, b) => a.y - b.y);
  return (a) => {
    const draw = ctx;
    draw.save();
    for (let j = 0; j < patches.length; j++) {
      const z = patches[j],
        p = z.art;
      const bloom = z.type === 0 ? season.buds : z.type === 1 ? season.spring : season.summer;
      let amount = smooth(z.threshold, z.threshold + 0.2, bloom);
      if (amount < 0.01) continue;
      if (!lake) amount *= 1 - smooth(0.09, 0.56, frac(G.frost[z.i]));
      if (amount < 0.009) continue;
      const gust = 0.083 * sin(3 * a + z.phase) + 0.044 * cos(5 * a + z.phase);
      const sc = scale * z.sz * (0.47 + 0.53 * amount);
      const c = cos(gust) * sc,
        s = sin(gust) * sc;
      draw.globalAlpha = clamp(amount * (0.83 + 0.14 * season.daylight));
      draw.setTransform(c, s, -s, c, z.x * scale, z.y * scale);
      p.draw(draw, -p.x, -p.y);
    }
    draw.restore();
  };
}
// The central light sits in the zero. Lake already has a moon, so it only
// needs a change of light on the disc and its reflection.
function skyLight(G) {
  const { ctx, scale, width: w, height: h, tall, short } = G;
  const radius = lake ? min(h * (short ? 0.09 : tall ? 0.06 : 0.079), w * 0.097) : G.zero.r;
  const cx = lake ? w * 0.5 : G.zero.x;
  const cy = lake ? h * (tall ? 0.267 : 0.203) : G.zero.y;
  const seed = rng(8790);
  const sun = layer(radius * 2.7, radius * 2.7, max(scale, 1.8));
  const p = sun.pen;
  const step = max(1.11, radius * 0.057);
  p.font = "bold " + step * 1.95 + "px Consolas, monospace";
  const mask = paper ? ["#cb641d", "#c35819", "#e19722"] : ["#fff1c9", "#ffb546", "#ffc25b"];
  for (let y = -radius; y <= radius; y += step * 1.06)
    for (let x = -radius; x <= radius; x += step * 0.94) {
      const u = x / radius,
        v = y / radius,
        dist = sqrt(u * u + v * v);
      if (dist >= 1) continue;
      const r = seed(),
        depth = clamp(1.32 - dist + 0.24 * seed());
      p.fillStyle = mask[r < 0.19 ? 0 : r < 0.66 ? 1 : 2];
      p.globalAlpha = 0.36 + 0.64 * depth;
      p.fillText(
        r < 0.2 ? "0" : r < 0.51 ? "#" : r < 0.83 ? "@" : "X",
        radius * 1.35 + x,
        radius * 1.35 + y,
        step * 1.32,
      );
    }
  const stars = [];
  for (let i = 0; i < min(96, w * 0.075); i++) {
    const u = seed(),
      v = seed() * 0.354;
    if (abs(u - 0.5) < 0.192 && abs(v - 0.19) < 0.13) continue;
    stars.push([u * w, v * h, 0.33 + 0.67 * seed(), seed() * TAU, seed()]);
  }
  const halo = layer(radius * 8, radius * 8, min(1, scale));
  const center = radius * 4;
  const haze = halo.pen.createRadialGradient(center, center, 0, center, center, radius * 3.82);
  haze.addColorStop(0, paper ? "rgba(246,166,43,.40)" : "rgba(255,215,127,.51)");
  haze.addColorStop(0.29, paper ? "rgba(252,189,62,.16)" : "rgba(254,182,68,.22)");
  haze.addColorStop(1, "rgba(239,130,45,0)");
  halo.pen.fillStyle = haze;
  halo.pen.fillRect(0, 0, radius * 8, radius * 8);
  function light(a) {
    const s = season;
    if (s.classic) return;
    ctx.save();
    ctx.scale(scale, scale);
    if (!lake && !paper && s.daylight < 1) {
      ctx.font = "bold " + max(3, min(7.5, h * 0.011, w * 0.013)) + "px Consolas, monospace";
      ctx.fillStyle = "#ffddb7";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [x, y, v, phase, k] of stars) {
        ctx.globalAlpha = clamp(
          v *
            (0.54 + 0.34 * sin(2 * a + phase)) *
            (1 - s.daylight) *
            (1 - s.snow * 0.86) *
            smooth(h * 0.35, h * 0.13, y),
        );
        ctx.fillText(k > 0.91 ? "+" : ".", x, y);
      }
    }
    const warmth =
      (0.13 + 0.34 * s.spring + 0.83 * s.summer + 0.25 * s.autumn) * s.daylight * (0.48 + 0.52 * s.sun);
    const twilight = 0.68 * s.edge;
    ctx.globalAlpha = clamp((warmth + twilight) * (1 - 0.73 * s.snow) * (0.95 + 0.05 * sin(2 * a)));
    if (ctx.globalAlpha > 0.002) halo.draw(ctx, cx - center, cy - center);
    if (!lake && s.daylight + s.edge > 0.002) {
      ctx.save();
      ctx.translate(cx, cy);
      if (paper) ctx.transform(1, 0, -0.18, 0.92, 0, 0);
      ctx.scale(paper ? 0.781 : 0.83, paper ? 0.91 : 0.94);
      ctx.globalAlpha = clamp(
        (0.88 * s.summer + 0.39 * s.spring + 0.26 * s.autumn) * s.daylight + 0.28 * s.edge,
      );
      sun.draw(ctx, -radius * 1.35, -radius * 1.35);
      ctx.restore();
    }
    ctx.restore();
  }
  return light;
}
function airborne(G, box) {
  const { width: w, height: h, tall, ctx, scale, demo } = G;
  const seed = rng(lake ? 6277 : paper ? 7741 : 2657);
  const count = round(min(demo ? 158 : 295, max(tall ? 80 : 93, (w * h) / 3970)));
  const drifting = Array.from({ length: count }, () => {
    const z = pow(seed(), 1.32);
    return {
      x: seed(),
      y: seed(),
      z,
      phase: seed() * TAU,
      rate: 1 + floor(z * 3.65),
      weight: seed(),
      sway: 1 + floor(seed() * 3),
    };
  });
  // Rasterise the weather once. Only the position, tilt, and light change.
  function sprite(symbol, ink, size) {
    const art = layer(size * 1.7, size * 1.7, max(2, scale)),
      p = art.pen;
    p.font = "bold " + size + "px Consolas, Menlo, monospace";
    if (paper && ink === "#ffffff") {
      p.lineWidth = max(0.42, size * 0.072);
      p.strokeStyle = "#76869b";
      p.strokeText(symbol, size * 0.85, size * 0.85);
    }
    p.fillStyle = ink;
    p.fillText(symbol, size * 0.85, size * 0.85);
    return art;
  }
  const flakes = [".", "+", "*", "x"].map((m, j) =>
    sprite(m, j === 3 && !paper ? "#abbddc" : "#ffffff", j ? 13 : 19),
  );
  const petals = ["'", "{", ")", "~"].map((m, j) =>
    sprite(
      m,
      paper
        ? ["#c3536b", "#d57068", "#bc4b66", "#c382a0"][j]
        : ["#fff2e4", "#ffdadf", "#efbdcf", "#ffcbad"][j],
      13,
    ),
  );
  // Coherent strokes along a tiny midrib. Edge-on leaves narrow as they turn.
  const leaves = Array.from({ length: 4 }, (_, j) => {
    const patch = layer(21, 21, max(2, scale)),
      p = patch.pen;
    p.fillStyle = ["#b55822", "#d69033", "#ee8b39", "#a2441c"][j];
    p.font = "bold 4.3px Consolas, monospace";
    const lines = [
      ["  /", " /#", "(#/", "V/", "|"],
      ["  .", " /X", "<@>", "Y/", "/"],
      ["   /", " /%/", "/M/", "/.", "\\"],
      [" . ", "/W+", "{#}", "V/", "|"],
    ][j];
    for (let i = 0; i < lines.length; i++)
      for (let q = 0; q < lines[i].length; q++) {
        const c = lines[i][q];
        if (c === " ") continue;
        p.fillText(c, 10.5 + (q - 1) * 1.89, 10.5 + (i - 2) * 1.97, 2.4);
      }
    return patch;
  });
  const pollen = [".", ",", "*", "."].map((m, j) =>
    sprite(m, paper ? "#a87825" : "#ffce72", j === 2 ? 10 : 17),
  );
  const limit = G.tall ? 0.237 : 0.182;
  function fly(a, opacity, set, wind, speed, portion) {
    if (opacity < 0.003) return;
    const snow = set === flakes,
      autumn = set === leaves,
      drift = set === pollen,
      petal = set === petals;
    const n = round(count * portion);
    for (let i = 0; i < n; i++) {
      const p = drifting[i];
      const alpha = smooth(-0.08, 0.145, opacity - p.weight) * smooth(0, 0.14, opacity);
      if (alpha < 0.017) continue;
      const wave = a * p.sway + p.phase;
      const v = drift
        ? frac(p.y - a / TAU + p.phase * 0.42)
        : frac(p.y + (a / TAU) * max(1, round(p.rate * speed)));
      const x0 = frac(p.x + 0.084 * cos(wave) + 0.038 * sin(wave * 2) + wind * v);
      let px = x0 * (w + 36) - 18;
      let py = drift ? h * (0.36 + 0.69 * v) : v * (h + 42) - 21;
      const margin =
        smooth(0, 0.033, x0) * smooth(1, 0.967, x0) * smooth(0.0, 0.046, v) * smooth(1, 0.958, v);
      const clear =
        1 -
        0.968 *
          smooth(limit + 0.088, limit - 0.019, abs(px / w - 0.5)) *
          smooth(0.17, 0.067, abs(py / h - (tall ? 0.237 : 0.201)));
      const nearSign = max(abs(px - box.x) / box.w, abs(py - box.y) / box.h);
      const amount = alpha * clear * margin * (0.46 + 0.47 * p.z) * smooth(0.46, 0.79, nearSign);
      if (amount < 0.015) continue;
      const size = (tall ? 0.83 : 1) * (0.35 + 0.79 * p.z) * (autumn ? 1.19 : drift ? 0.78 : 1);
      const phase = autumn ? wave : petal ? 0.79 * sin(wave) : 0.18 * sin(wave);
      const face = autumn ? 0.39 + 0.61 * abs(cos(2 * a + p.phase)) : 1;
      const c = cos(phase) * size * scale,
        s = sin(phase) * size * scale;
      ctx.setTransform(c * face, s * face, -s, c, px * scale, py * scale);
      ctx.globalAlpha = clamp(amount * (snow ? 1 : 0.94));
      const stamp = set[snow && p.z < 0.29 ? 0 : i % 4];
      const extent = stamp.img.width / max(2, scale);
      stamp.draw(ctx, -extent * 0.5, -extent * 0.5);
    }
  }
  return (a) => {
    if (season.classic) return;
    ctx.save();
    fly(a, pow(season.fall, 0.72), flakes, 0.151, 1, 1);
    fly(a, season.spring, petals, 0.214, 0.61, 0.176);
    fly(a, season.autumn, leaves, 0.295, 0.67, 0.241);
    fly(a, season.summer * season.daylight, pollen, 0.081, 0.29, 0.12);
    ctx.restore();
  };
}
function makeWeather(grid, box) {
  const field = snowfield(grid);
  const sun = skyLight(grid);
  const petals = airborne(grid, box);
  const meadow = groundFlowers(grid);
  const trail = lake ? waterRings(grid) : trailMarks(grid);
  const wings = lake ? null : butterflies(grid);
  const refresh = () => {
    seasonalInks(season);
    if (lake) grid.ice.refresh(season);
    field.update(season);
    grid.invalidate();
  };
  refresh();
  function draw(a) {
    if (season.classic) return;
    sun(a);
    meadow(a);
    if (wings) wings(a);
    petals(a);
  }
  return { draw, trail, refresh };
}

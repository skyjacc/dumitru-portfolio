// The generated landscape supplies luminance only.
// The browser draws text cells, not the reference image.
const topography = [WIDE_TERRAIN, TALL_TERRAIN];
function terrain(tall) {
  const w = tall ? 215 : 460,
    h = tall ? 424 : 271;
  const enc = atob(topography[tall ? 1 : 0]);
  let sample = (x, y) => {
    let fx = clamp(x) * (w - 1),
      fy = clamp(y) * (h - 1),
      col = floor(fx),
      row = floor(fy);
    const p = row * w + col,
      q = min(p + w, (h - 1) * w + col);
    const c = col === w - 1 ? 0 : 1;
    let a = enc.charCodeAt(p),
      b = enc.charCodeAt(p + c),
      d = enc.charCodeAt(q),
      e = enc.charCodeAt(q + c);
    return mix(mix(a, b, fx - col), mix(d, e, fx - col), fy - row) / 255;
  };
  return sample;
}

// Mist. Luminance and the centreline are taken from the two original studies.
// Let the path decay into the cloud, keeping the two banks distinct up close.
function makePass(grid) {
  const { width: w, height: h, sx, sy, rows: R, cols: C, cells, put, tall, short } = grid;
  const seed = rng(14107),
    map = terrain(tall);
  const C0 = C * R,
    base = new Uint32Array(C0),
    floats = [],
    grass = [];
  const sky = surface(C * 3, R * 3),
    ctx = sky.getContext("2d", { willReadFrequently: true });
  const txtHeight = min(w * 0.201, h * 0.144),
    size = txtHeight * 1.41;
  const lost = "404";
  ctx.save();
  ctx.scale(3 / sx, 3 / sy);
  ctx.font = "400 " + size + 'px Georgia, "Times New Roman",serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  const m = ctx.measureText(lost);
  // The old-style zero is shorter than the fours in some serif fonts.
  const zero = ctx.measureText("0");
  const vertical = txtHeight / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  grid.zero = {
    x: w * 0.495 + 0.99 * (zero.actualBoundingBoxRight - zero.actualBoundingBoxLeft) * 0.5,
    y:
      h * (tall ? 0.205 : 0.195) +
      vertical *
        (m.actualBoundingBoxAscent -
          m.actualBoundingBoxDescent -
          zero.actualBoundingBoxAscent +
          zero.actualBoundingBoxDescent) *
        0.5,
    r: min(
      (zero.actualBoundingBoxAscent + zero.actualBoundingBoxDescent) * vertical * 0.312,
      zero.width * 0.315,
    ),
  };
  ctx.translate(w * 0.495, h * (tall ? 0.205 : 0.195));
  ctx.scale(0.99, txtHeight / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  ctx.fillText(lost, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * 0.5);
  ctx.restore();
  const label = ctx.getImageData(0, 0, C * 3, R * 3).data;
  const natural = tall ? 0.462 : 1.777,
    aspect = w / h;
  const s = clamp(1.0 - abs(aspect - natural) * 0.138);
  const roadPath = tall
    ? [
        [0.43, 0.501, 0.004],
        [0.44, 0.543, 0.009],
        [0.457, 0.473, 0.015],
        [0.488, 0.602, 0.025],
        [0.516, 0.466, 0.029],
        [0.538, 0.321, 0.035],
        [0.564, 0.274, 0.056],
        [0.591, 0.324, 0.061],
        [0.614, 0.426, 0.068],
        [0.649, 0.472, 0.076],
        [0.673, 0.471, 0.075],
        [0.716, 0.414, 0.079],
        [0.746, 0.384, 0.078],
        [0.792, 0.304, 0.104],
        [0.83, 0.263, 0.093],
        [0.903, 0.211, 0.116],
        [0.98, 0.211, 0.116],
      ]
    : [
        [0.443, 0.491, 0.003],
        [0.46, 0.467, 0.007],
        [0.477, 0.486, 0.009],
        [0.493, 0.51, 0.008],
        [0.51, 0.521, 0.01],
        [0.526, 0.49, 0.009],
        [0.545, 0.462, 0.011],
        [0.565, 0.444, 0.012],
        [0.582, 0.439, 0.014],
        [0.599, 0.447, 0.014],
        [0.645, 0.492, 0.018],
        [0.681, 0.523, 0.022],
        [0.703, 0.527, 0.025],
        [0.729, 0.512, 0.024],
        [0.756, 0.494, 0.023],
        [0.8, 0.47, 0.029],
        [0.846, 0.452, 0.037],
        [0.903, 0.452, 0.042],
        [1, 0.456, 0.063],
      ];

  // Continue the path up to the camera. Interpolate the bends to avoid corners.
  roadPath[roadPath.length - 1] = tall ? [1, 0.24, 0.159] : [1, 0.411, 0.071];
  const trace = (v) => {
    let j = 0;
    while (j < roadPath.length - 2 && roadPath[j + 1][0] < v) j++;
    const [a, b, c, d] = [
      roadPath[max(0, j - 1)],
      roadPath[j],
      roadPath[j + 1],
      roadPath[min(j + 2, roadPath.length - 1)],
    ];
    const t = clamp((v - b[0]) / (c[0] - b[0]));
    const curve = (k) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * sq(t) +
        (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t);
    return [curve(1), curve(2)];
  };
  const toMap = (u) => 0.5 + (u - 0.5) * max(0.92, s);
  const project = (v) => 0.425 + (v - 0.425) * (tall ? max(0.9, 1 - (aspect - natural) * 0.34) : 1);
  const heights = Array.from({ length: C }, (_, x) => {
    let u = (x + 0.5) / C,
      t = toMap(u),
      f = abs(t - 0.49) * 2;
    let d0 = 0.426 - 0.19 * pow(f, 1.31) + 0.17 * (fbm(6.7 * t, 36) - 0.55) + 0.011 * sin(47 * t);
    let d1 = 0.478 - 0.127 * pow(f, 1.54) + 0.116 * (fbm(7.5 * t, 11.86) - 0.49);
    let d2 = 0.52 - 0.077 * pow(f, 1.29) + 0.082 * (fbm(7.5 * t, 13) - 0.53);
    let front = tall
      ? 0.437 + 0.169 * pow(abs(t - 0.354) * 1.61, 1.52)
      : 0.432 + 0.191 * pow(abs(t - 0.448) * 1.94, 1.69);
    front += 0.032 * (fbm(20 * t, 37) - 0.5) + 0.011 * sin(14 * t) + 0.0027 * (seed() - 0.5);
    return [d0, d1, d2, front];
  });
  const ground = [];
  for (let y = 0; y < R; y++) {
    const v = (y + 0.5) / R,
      V = project(v);
    let [path, width] = trace(V);
    if (tall) path -= 0.062 * bell((V - 0.673) / 0.065);
    width *= tall ? 0.96 : 1.04;
    const z = smooth(0.441, 1, V),
      level = clamp((V - 0.439) / 0.56);
    ground.push([path, width]);
    for (let x = 0; x < C; x++) {
      const i = x + y * C,
        u = (x + 0.5) / C,
        U = toMap(u),
        nu = abs(u - 0.5) * 2;
      const px = map(U, V);
      const detail =
        clamp(
          0.5 +
            (px -
              0.25 *
                (map(U - 0.008, V - 0.007) +
                  map(U + 0.008, V + 0.007) +
                  map(U + 0.008, V - 0.007) +
                  map(U - 0.008, V + 0.007))) *
              2.65,
        ) - 0.5;
      const [r1, r2, r3, front] = heights[x];
      const grain = seed(),
        p = fbm(U * 13, V * 25),
        splinter = noise(x * 0.45, y * 0.94);
      let l,
        co = 0,
        mode = 0;
      let region = 4;
      let mist = 0;
      if (V < front) {
        const n = fbm(4.3 * U + 31, 13.7 * V + 1.6 * U);
        // Let each thread of vapour taper at its own altitude. The bell curves
        // have no shared starting row, including when a summit rises behind them.
        const drift = 0.031 * sin(U * 7 + 0.32) + 0.015 * sin(U * 17.6 - 0.61) + 0.043 * (n - 0.5);
        const altitude = V - 0.417 + drift;
        const veil = bell(altitude / (0.169 + 0.061 * (p - 0.41)));
        const wisp = bell((altitude + 0.028 + 0.043 * (p - 0.5)) / 0.071);
        const well = bell((U - 0.498) / 0.182) * bell((V - 0.183) / 0.095);
        let air = veil * (0.122 + 0.154 * n + 0.085 * p + 0.073 * px + 0.096 * grain);
        air += wisp * (0.057 + 0.173 * px + 0.086 * n);
        air += 0.177 * bell((U - 0.578) / 0.168) * bell((V - 0.378 + 0.42 * drift) / 0.113);
        air += 0.062 * bell((V - 0.216 + drift * 0.86) / 0.171) * (0.31 + n);
        air *= 1 - 0.595 * well;
        l = air;
        co = 0;
        if (V >= r1) {
          region = 3;
          let lift = smooth(0, 0.172, V - r1);
          const silhouette = smooth(0.092, 0.309, V) * smooth(-0.003, 0.014, V - r1);
          l = mix(air, mix(0.082 + 0.103 * p + 0.021 * grain + 0.091 * px, air, lift), silhouette);
          if (silhouette > 0.28) {
            co = 9;
            mode = 3;
          }
        }
        if (V >= r2) {
          let lift = smooth(0, 0.12, V - r2);
          l = mix(0.099 + 0.105 * p + 0.041 * grain + 0.049 * px, 0.452 + 0.125 * p, lift);
          co = 1;
          mode = 4;
        }
        if (V >= r3) {
          l = 0.04 + 0.067 * grain + 0.081 * p;
          co = 1;
          mode = 4;
        }
        mist =
          (0.51 * bell((V - 0.369 - 0.024 * sin(8 * U) + 0.43 * drift) / 0.075) +
            0.61 * bell((V - 0.428 + 0.028 * sin(14 * U)) / 0.084) +
            0.154 * veil) *
          (0.33 + 0.67 * px) *
          (1 - 0.72 * well);
        if (V >= r2) mist *= 0.77;
        l *= 0.87 + 0.28 * grain;
      } else {
        region = 1;
        let lit = clamp((px - 0.048) * 3.94);
        const rolling = (0.39 + 0.61 * p) * (0.5 + 0.7 * grain);
        const edge = V - front;
        const nearRoad = abs(U - path) / max(width, 0.003);
        grid.relief[i] =
          0.67 * bell((edge - 0.016) / 0.089) +
          0.51 * lit +
          0.21 * detail -
          0.51 * bell((nearRoad - 1.11) / 0.34) -
          0.48 * pow(nu, 2) -
          0.31 * z;
        let meadow =
          0.154 + 0.4 * lit + 0.08 * detail + 0.32 * bell((edge - 0.012) / 0.021) + 0.062 * splinter;
        meadow *= rolling * (1 - 0.41 * z);
        meadow += 0.096 * bell((edge - 0.039) / 0.082) * (0.16 + 0.84 * p);
        meadow *= 1 - 0.36 * bell((nearRoad - 1.42) / 0.55);
        l = meadow;
        co = p > 0.502 || lit > 0.305 ? 8 : 1;
        mode = 4;
        if ((lit > 0.58 || grain > 0.89) && nearRoad > 1.3) {
          l += 0.16 * grain;
          co = 7;
        }
        if (V > 0.434) {
          const texture = fbm(U * 84 + 47, V * 139);
          const q = nearRoad + (grain - 0.5) * 0.136 + (texture - 0.49) * 0.234;
          const seam = smooth(1.09, 0.77, q);
          if (q < 1.38) {
            const rock = fbm(U * 55, V * 89);
            let foot = 0.45 + 0.49 * rock + 0.15 * grain + 0.145 * texture;
            foot *= 0.79 + 0.24 * bell((q - 0.43) / 0.34);
            foot += (grain > 0.91 ? 0.091 : 0) - 0.16 * bell((q - 0.88) / 0.17);
            foot *= 0.62 + 0.38 * smooth(0.445, 0.631, V);
            foot *= 1 - 0.43 * z + 0.127 * grain;
            if (grain < 0.075 * 0.94 + level * 0.045) foot *= 0.43 + 0.4 * texture;
            if (q < 1.07) l = mix(meadow * 0.63, foot, seam);
            if (q < 0.992) {
              region = 2;
              co = rock > 0.65 || texture > 0.72 ? 2 : grain > 0.42 ? 6 : 10;
              mode = grain > 0.38 ? 3 : 1;
            } else {
              l =
                meadow * (0.28 + 0.3 * grain) +
                0.36 * bell((q - 1.187) / 0.086) * (0.19 + 0.87 * grain);
              co = grain > 0.52 ? 7 : 1;
              mode = 3;
            }
          }
        }
        mist = 0.19 * bell((edge + 0.005) / 0.07) * smooth(0.28, 0.11, abs(U - 0.52));
      }
      const pos = (y * 3 * C * 3 + x * 3) * 4 + 3;
      let opacity = 0;
      if (v < 0.315) {
        for (let ii = 0; ii < 3; ii++)
          for (let j = 0; j < 3; j++) opacity += label[pos + (ii * C * 3 + j) * 4];
        opacity /= 2295;
      }
      if (opacity > 0.064) {
        l = mix(0.076 + l * 0.44, 1, opacity) + grain * 0.077;
        co = 2;
        mode = 2;
        mist = 0;
        region = 0;
      }
      l = clamp(l * (1 - 0.51 * pow(nu, 2.1) - 0.11 * smooth(0.78, 1, v)));
      if (mist > 0.012 && v < 0.68) {
        const p0 = u * 12.23 + v * 5.7 + 3.6 * fbm(4 * u, 13 * v),
          q = u * 4.74 - v * 68 + 1.6 * noise(u * 10, v * 38);
        const weight = mist * (0.144 + 0.172 * px) * (1 - 0.22 * nu);
        floats.push({
          i,
          l,
          co,
          mode,
          grain,
          weight,
          xa: cos(p0),
          ya: sin(p0),
          xb: cos(q),
          yb: sin(q),
        });
      }
      base[i] = density(co, l, mode, grain);
      grid.material[i] = region;
    }
  }
  const patch = rng(245513);
  const amount = round(min(840, max(150, w * (tall ? 0.53 : 0.5))));
  for (let i = 0; i < amount; i++) {
    const u = patch(),
      v = 0.552 + 0.512 * sqrt(patch());
    const [path, width] = ground[min(R - 1, floor(v * R))];
    const dist = abs(toMap(u) - path) / width;
    if (dist < 1.17 || v < heights[floor(u * C)][3]) continue;
    const zone = fbm(u * 10.6, v * 17);
    const length =
      h * (0.011 + 0.109 * sq((v - 0.49) * 1.77)) * (0.31 + 0.93 * patch()) * (0.43 + 0.72 * zone);
    grass.push([u * w, v * h, length, clamp((0.69 + 0.38 * patch()) * (0.33 + 0.84 * zone))]);
  }
  const trees = [];
  for (const [center, foot, rise] of tall
    ? [
        [0.208, 0.493, 0.16],
        [0.09, 0.507, 0.064],
        [0.846, 0.516, 0.061],
      ]
    : [
        [0.271, 0.513, 0.237],
        [0.214, 0.532, 0.111],
        [0.114, 0.552, 0.086],
        [0.836, 0.599, 0.096],
      ]) {
    for (let j = 0; j < 9; j++) {
      let x = center + (seed() - 0.5) * (tall ? 0.176 : 0.092);
      const base = heights[min(C - 1, max(0, floor(x * C)))][3];
      const d = clamp(rise * (0.1 + 0.73 * seed()));
      trees.push([x, base + 0.026 + 0.033 * seed(), d, 0.64 + 0.33 * seed(), x > 0.5 ? -1 : 1, 0.182]);
    }
    trees.push([center, foot, rise, 0.98, center > 0.5 ? -1 : 1, 0.173]);
  }
  pineLayer(grid, trees, 2451);
  const stalks = breeze(grid, grass, 7208);
  const motes = Array.from({ length: tall ? 19 : 31 }, () => [seed(), seed(), seed(), seed(), seed()]);
  const sparks = makeFireflies(grid, motes);
  function render(a) {
    const c = cos(a),
      s = sin(a),
      cc = cos(2 * a),
      ss = sin(2 * a);
    cells.set(base);
    for (let i = 0; i < floats.length; i++) {
      const p = floats[i];
      const fog = clamp(0.46 + 0.35 * (p.xa * c + p.ya * s) + 0.245 * (p.xb * cc - p.yb * ss));
      const level = clamp(p.l + (0.07 + fog) * p.weight);
      cells[p.i] = density(p.co, level, p.mode, p.grain);
    }
  }
  return {
    render,
    detail(a) {
      stalks(a);
      sparks(a);
    },
  };
}

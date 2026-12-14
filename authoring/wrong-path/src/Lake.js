// An asymmetric valley. The distant shore, near needles and reflections
// are derived from the same contours in world space.
function makeLand(G) {
  const { cols: C, rows: R, width: w, height: h, sx, sy, tall, short, cells, put } = G;
  const seed = rng(98131);
  const horizon = round(R * (tall ? 0.518 : 0.474)),
    hY = horizon * sy;
  const moonX = (C - 1) * 0.5,
    moonY = R * (tall ? 0.267 : 0.203);
  const radius = min(h * (short ? 0.09 : tall ? 0.06 : 0.079), w * 0.097),
    rx = radius / sx,
    ry = radius / sy;
  const span = radius * 2.15;
  const letters = surface(C * 3, R * 3),
    brush = letters.getContext("2d", { willReadFrequently: true });
  const size = radius * 2.7;
  function four(sign) {
    brush.save();
    brush.scale(3 / sx, 3 / sy);
    brush.fillStyle = "#fff";
    brush.font = "400 " + size + 'px Georgia, "Times New Roman",serif';
    brush.textBaseline = "alphabetic";
    brush.textAlign = "center";
    let metrics = brush.measureText("4"),
      a = metrics.actualBoundingBoxAscent,
      d = metrics.actualBoundingBoxDescent;
    brush.translate(w * 0.5 + sign * span, moonY * sy);
    brush.scale((radius * 1.65) / max(1, metrics.width), (radius * 2.08) / max(1, a + d));
    brush.fillText("4", 0, (a - d) * 0.5);
    brush.restore();
  }
  four(-1);
  four(1);
  const text = brush.getImageData(0, 0, C * 3, R * 3).data;
  let values = new Float32Array(C * R),
    colors = new Uint8Array(C * R),
    kind = new Uint8Array(C * R),
    textCells = [],
    cloudCells = [],
    stars = [];
  const mountain = new Float32Array(C),
    hill = new Float32Array(C),
    ridge = new Float32Array(C);

  const hash = Float32Array.from({ length: C * R }, () => seed());
  for (let x = 0; x < C; x++) {
    const u = x / C,
      t = abs(u - 0.51) * 2;
    mountain[x] =
      horizon -
      R *
        (0.052 +
          0.143 * pow(t, 1.05) +
          0.117 * (fbm(u * 9.7, 8) - 0.43) +
          0.038 * sin(12 * u + 2.7) +
          0.031 * sin(21 * u - 0.7));
    hill[x] =
      horizon -
      R * (0.023 + 0.088 * pow(t, 1.51) + 0.053 * (fbm(u * 11, 14) - 0.5) + 0.011 * cos(32 * u));
    ridge[x] = horizon - R * (0.011 + 0.077 * pow(t, 2.6) + 0.025 * (fbm(u * 10, 66) - 0.5));
  }
  const store = (x, y, v, c, k = 0) => {
    if (x < 0 || x >= C || y < 0 || y >= R) return;
    const i = y * C + x;
    values[i] = v;
    colors[i] = c;
    kind[i] = k;
  };
  for (let y = 0; y < horizon; y++)
    for (let x = 0; x < C; x++) {
      let i = y * C + x,
        u = (x + 0.5) / C,
        v = y / R,
        rad = abs(u - 0.5) * 2;
      const side = smooth(0.03, 0.93, rad),
        r = hash[i];
      const depth = (horizon - y) / R;
      const m = mountain[x],
        h = hill[x],
        d = ridge[x];
      let val =
        -0.017 +
        0.052 * fbm(u * 9, v * 21) +
        0.59 * bell((depth - 0.106) / 0.103) +
        0.119 * bell((depth - 0.184) / 0.071) * side;
      let co = 0,
        style = 0;
      let terrain = 0;
      if (y >= m) {
        terrain = 1;
        val =
          0.067 + (0.294 * (y - m)) / max(1, horizon - m) + 0.123 * fbm(x * 0.13, y * 0.39) + 0.046 * r;
        if (y < m + 0.75) val += 0.058;
        co = 9;
        style = 3;
      }
      if (y >= h) {
        terrain = 2;
        val =
          0.024 + (0.115 * (y - h)) / max(1, horizon - h) + 0.053 * r + 0.037 * fbm(x * 0.16, y * 0.4);
        style = 4;
        co = 1;
      }
      if (y >= d) {
        terrain = 3;
        val = 0.019 + 0.084 * r + 0.029 * fbm(x * 0.23, y * 0.49);
        co = 1;
        style = 4;
      }
      const dx = (x - moonX) / rx,
        dy = (y - moonY) / ry,
        rr = sqrt(dx * dx + dy * dy);
      const position = (y * 3 * C * 3 + x * 3) * 4 + 3;
      let opacity = 0;
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) opacity += text[position + (j * C * 3 + k) * 4];
      opacity /= 2295;
      if (rr < 1.035) {
        const sea = fbm(dx * 2.7 + 12, dy * 3.1 + 31);
        const crater = fbm(dx * 7.7 + 72, dy * 7.5 + 11);
        const t = clamp(
          0.35 +
            0.54 * sea +
            0.39 * crater -
            0.107 * dx -
            0.184 * dy +
            r * 0.087 +
            0.089 * bell((rr - 0.91) / 0.062),
        );
        val = t * smooth(1.045, 0.954, rr);
        co = sea > 0.71 ? 4 : t > 0.926 ? 15 : t > 0.68 ? 3 : 12;
        style = 2;
        textCells.push([x, y, true]);
      } else if (opacity > 0.105) {
        val = clamp(0.235 + 0.78 * opacity + 0.071 * r - 0.082 * dy);
        co = y > moonY + 0.48 * ry ? 11 : 2;
        style = 2;
        textCells.push([x, y, false]);
      } else {
        if (rr < 1.7 && terrain === 0) {
          const glow = 0.132 * bell((rr - 0.997) / 0.265) * (0.8 + 0.34 * r);
          if (glow > val * 0.37) {
            val += glow;
            co = 5;
          }
        }
        val *= 0.77 + 0.47 * r;
        if (terrain === 0 && r > 0.9945 && rr > 1.53 && v > 0.058 && y < m - 2) {
          stars.push({ x, y, r: seed(), d: seed(), n: 1 + floor(seed() * 4) });
        }
      }
      store(x, y, val, co, style);
      G.material[i] = rr < 1.035 ? 7 : opacity > 0.105 ? 0 : terrain ? 3 : 4;
    }
  function pine(x, y, height, light, back) {
    const px = round(x),
      py = round(y),
      ht = max(2, height);
    const lean = ((seed() - 0.5) * 0.084 * ht * sy) / sx;
    const width = ((ht * sy) / sx) * (0.13 + seed() * 0.067),
      id = seed() * 68;
    for (let j = 0; j < ceil(ht); j++) {
      const f = j / ht;
      let tx = px + round(lean * (1 - f));
      const b = py - round(ht) + j;
      let widthAt =
        width * (0.05 + 0.95 * pow(f, 0.81)) * (0.55 + 0.45 * frac(f * 7 + 0.09 * noise(id, j * 0.88)));
      if (f > 0.87) widthAt *= 0.89;
      for (let p = -ceil(widthAt); p <= ceil(widthAt); p++) {
        const ex = tx + p;
        if (ex < 0 || ex >= C || b >= horizon || b < 0) continue;
        let u = abs(p) / max(0.6, widthAt);
        let z = seed();
        if (p !== 0 && u > 0.56 + z * 0.55) continue;
        const edge = (x < C * 0.5 ? p : -p) > widthAt * 0.28;
        let l = light * (0.26 + 0.73 * z) * (edge ? 1.36 : 0.52) + 0.001 * seed();
        if (back && u > 0.573) l += 0.021;
        store(ex, b, l, edge ? (back ? 0 : 8) : 1, 4);
      }
    }
  }
  for (let layer = 0; layer < 3; layer++) {
    let count = layer === 1 ? C * 0.83 : C * 0.62;
    for (let i = 0; i < count; i++) {
      let x = floor(seed() * C),
        d = 2 * abs(x / C - 0.5);
      const high = [hill, ridge, ridge][layer][x] + (layer === 2 ? 2 : 1);
      const ht =
        R *
        (layer === 0 ? 0.025 : layer === 1 ? 0.052 : 0.096) *
        (0.14 + 0.96 * pow(d, 1.7)) *
        (0.3 + 0.95 * seed());
      pine(x, high, ht, layer === 0 ? 0.15 : layer === 1 ? 0.1 : 0.073, layer === 0);
    }
  }

  const forest = [];
  const plan = rng(5096);
  const horizonV = (horizon * sy) / h;
  const limits = [
    [0.011, 0.168],
    [0.063, 0.206],
    [0.103, 0.277],
    [0.143, 0.184],
    [0.189, 0.127],
    [0.211, 0.148],
    [0.256, 0.08],
    [0.316, 0.064],
    [0.671, 0.054],
    [0.768, 0.097],
    [0.823, 0.148],
    [0.856, 0.106],
    [0.917, 0.222],
    [0.948, 0.192],
    [0.985, 0.164],
  ];
  for (const [x, size] of limits) {
    const rise = size * (tall ? 0.72 : 1);
    const side = x < 0.5 ? 1 : -1;
    let y = horizonV - (0.002 + 0.005 * pow(abs(x - 0.46) * 2, 2));
    for (let j = 0; j < 2; j++) {
      const dx = (plan() - 0.5) * (tall ? 0.11 : 0.056);
      forest.push([
        x + dx,
        y - 0.016 * plan(),
        rise * (0.27 + 0.54 * plan()),
        0.66,
        side,
        0.14 + 0.05 * plan(),
      ]);
    }
    forest.push([x, y, rise, 0.98, side, 0.175]);
  }
  pineLayer(G, forest, 10933);
  // Patches of travelling mist. Turbulence is periodic in time and continuous in space.
  for (let y = 0; y < horizon; y++)
    for (let x = 0; x < C; x++) {
      const u = x / C,
        i = y * C + x;
      let v = (horizon - y) / R;
      if (v < 0.21) {
        const field =
          0.6 * bell((v - 0.067 - 0.018 * sin(u * 7)) / 0.046) + 0.49 * bell((v - 0.014) / 0.026);
        const cut = smooth(0, 0.29, u) * smooth(1, 0.71, u);
        const mag = (0.31 + 0.69 * cut) * field * max(0.11, 0.96 - values[i]) * 1.05;
        if (mag > 0.012)
          cloudCells.push({
            i,
            magnitude: mag,
            cx: cos(u * 14 + sin(y * 0.42) + v * 37),
            sy: sin(u * 14 + sin(y * 0.42) + v * 37),
            cx2: cos(u * 5 + v * 116),
            sy2: sin(u * 5 + v * 116),
            co: colors[i],
          });
      }
    }
  const sky = new Uint32Array(C * horizon);
  for (let i = 0; i < sky.length; i++) sky[i] = density(colors[i], values[i], kind[i], hash[i]);
  function skyLayer(a) {
    cells.set(sky);
    const p = sin(a),
      q = cos(a),
      u = sin(a * 2),
      v = cos(a * 2);
    for (let j = 0; j < textCells.length; j++) {
      const item = textCells[j];
      if (!item[2]) continue;
      const [x, y] = item,
        k = C * y + x;
      const sweep =
        sin(2 * a + (x - moonX) * 0.12 + (y - moonY) * 0.18) * 0.048 +
        0.036 * cos(a + (y - moonY) * 0.7);
      cells[k] = density(colors[k], values[k] * (0.94 + sweep), 2, hash[k]);
    }
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      let level =
        (0.36 + 0.36 * st.r + 0.27 * sin(st.n * a + st.d * 19)) * (1 - 0.89 * season.daylight);
      put(
        st.x,
        st.y,
        drawCode(st.d > 0.77 ? 10 : 2, level, st.r > 0.932 ? "+" : st.r > 0.67 ? "*" : "."),
      );
    }
    for (let k = 0; k < cloudCells.length; k++) {
      let f = cloudCells[k],
        i = f.i;
      let haze = 0.205 + 0.137 * (f.cx * p + f.sy * q) + 0.112 * (f.cx2 * v - f.sy2 * u);
      haze = max(0, haze) * f.magnitude;
      if (haze > 0.003) cells[i] = density(f.co, values[i] + haze, kind[i], hash[i]);
    }
  }

  const waves = [];
  for (let y = horizon; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x,
        z = (y - horizon) / (R - horizon),
        u = x / C;
      G.material[i] = 5;

      const m = round(horizon - 1 - z * R * 0.53 + 3 * noise(x * 0.22, y * 0.26));
      const mirrored = values[max(0, min(horizon - 1, m)) * C + x];
      const dist = abs(x - moonX) / rx;
      const spread = 0.41 + 0.79 * z;
      const river = bell(dist / (spread + 0.12));
      const side = abs(u - 0.5) * 2;
      const base =
        0.037 + 0.063 * noise(u * 8, z * 3) + 0.73 * mirrored * (1 - 0.74 * z) + 0.035 * hash[i];
      const light = river * (0.25 + 0.46 * bell((z - 0.27) / 0.32));
      const ripple = 9.8 * sqrt(z + 0.021) * TAU + 1.67 * noise(u * 6, z * 14) + 0.51 * u;
      const noise0 = fbm(u * 19, z * 122);

      const shore = max(0.06, 1 - pow(side, 2) * 0.82);
      // Mean height and two velocity components. Sine addition costs two multiplies per direction.
      waves.push({
        i,
        z,
        x,
        y,
        dist,
        river,
        noise0,
        base: base * shore,
        light: light * shore,
        shore,
        a: sin(ripple),
        b: cos(ripple),
        d: sin(u * 24 + noise0 * 5 + z * 28),
        e: cos(u * 24 + noise0 * 5 + z * 28),
      });
    }
  function waterLayer(a) {
    const cs = cos(4 * a),
      ss = sin(4 * a),
      du = cos(3 * a),
      dv = sin(3 * a);
    const { cover, plate } = G.ice;

    for (let j = 0; j < waves.length; j++) {
      const z = waves[j],
        i = z.i;
      if (G.material[i] === 6) continue;
      if (cover[i] >= 0.9999) {
        cells[i] = plate[i];
        continue;
      }
      const swell = z.b * cs + z.a * ss,
        crinkle = z.e * du - z.d * dv;
      let shine = clamp(0.47 + 0.51 * swell + 0.26 * crinkle + (z.noise0 - 0.51) * 1.43);
      let sun = clamp(z.river * (0.46 + 0.47 * shine + 0.17 * crinkle));
      let v = z.base * (0.66 + 0.39 * swell + 0.32 * shine) + 0.069 * shine * z.shore;
      v += z.light * (0.25 + 1.21 * shine) + 0.077 * pow(shine, 5) * z.shore;
      if (z.y === horizon)
        v = (0.2 + 0.31 * hash[i] + 0.14 * crinkle) * (z.river * 0.74 + 0.48) * z.shore;
      let tone = sun > 0.82 ? 4 : sun > 0.406 ? 3 : sun > 0.221 ? 5 : shine > 0.991 ? 6 : 14;
      if (z.y === horizon && sun > 0.36) tone = 10;
      cells[i] = density(tone, v, 1, hash[i]);
    }
    for (let j = 0; j < 51; j++) {
      const u = frac(j * 0.61803 + 0.11),
        s = hash[j * 7 + 21],
        t = hash[j * 3 + 12];
      let y = horizon + 1 + floor((R - horizon - 1) * u);
      let x = moonX + rx * (s - 0.5) * 1.72 * (0.57 + u) + 1.2 * sin(4 * a + 11 * t);
      let pulse = sq(0.5 + 0.5 * cos(a * (3 + (j % 3)) + s * 22)) * s;
      if (pulse < 0.075 || cover[y * C + round(x)] > 0.98) continue;
      put(x, y, drawCode(pulse > 0.45 ? 10 : 4, pulse * 0.8 + 0.17, j % 4 === 0 ? "~" : "-"));
    }
  }
  return {
    horizon,
    hY,
    moonX,
    moonY,
    rx,
    ry,
    hash,
    render(a) {
      skyLayer(a);
      waterLayer(a);
    },
  };
}
// A wooden jetty, with both rails and every plank sharing one vanishing point.
// Perspective is set in world depth. The last row of piles has lost its boards.
function makeWalk(G, L) {
  const { width: w, height: h, sx, sy, tall, short, cols: C, rows: R, scale, cells, ctx } = G;
  const { hash } = L,
    seed = rng(26911);
  const end = round((tall ? 0.655 : 0.642) * R) * sy;
  const bottom = R * sy,
    span = bottom - end;
  const centerFar = w * (tall ? 0.658 : 0.59),
    centerNear = w * (tall ? 0.686 : 0.606);
  const far = w * (tall ? 0.055 : 0.035),
    near = w * (tall ? 0.353 : 0.27);
  const middle = (z) => mix(centerFar, centerNear, z);
  const radius = (z) => mix(far, near, z);
  const position = (z, dir) => middle(z) + dir * radius(z);
  const height = (z) => end + span * z;
  const pier = new Uint32Array(C * R),
    indices = [];
  const nr = tall ? 18 : 16;
  const ranks = [0];
  for (let i = 1; i <= nr; i++) {
    const t = i / nr;
    const z = (pow(9, t) - 1) / 8;
    const py = round(height(z) / sy);
    if (py > ranks[ranks.length - 1]) ranks.push(py);
  }
  ranks[0] = round(end / sy);
  for (let y = ranks[0]; y < R; y++) {
    const z = ((y + 0.5) * sy - end) / span,
      left = position(z, -1),
      right = position(z, 1);
    let num = ranks.findIndex((row) => row > y) - 1;
    let y1 = ranks[num],
      y2 = ranks[num + 1],
      ht = max(1, y2 - y1);
    const cut = (y - y1) / ht,
      grain = 0.085 * noise(31, num * 2);
    for (let x = max(0, floor(left / sx)); x < C && x * sx < right; x++) {
      const i = y * C + x,
        px = (x + 0.5) * sx;
      const rand = hash[i],
        edge = min(px - left, right - px) / sx;
      if (edge < -0.28) continue;
      let u = (px - left) / (right - left);
      const lengthwise = fbm(u * 6.2 + num * 7, cut * 12 + sin(u * 13 + num) * 0.37);
      const line = noise(u * 32 + num * 9, cut * 53);
      let knot = bell((u - (0.11 + 0.78 * noise(num, 18.3))) / 0.042) * bell((cut - 0.46) / 0.37);
      let glint = bell((u - 0.328) / (0.17 + z * 0.12));
      const moist = clamp(
        0.19 + grain + 0.303 * lengthwise + 0.05 * line + 0.077 * rand - 0.143 * knot,
      );
      let value = (moist + 0.24 * glint * (0.41 + lengthwise)) * (1.15 - 0.54 * z);
      let hue = lengthwise > 0.49 ? 7 : 11;
      let mark = rand > 0.92 ? "=" : rand > 0.72 ? "~" : rand > 0.48 ? "-" : rand > 0.21 ? "_" : ":";
      if (line > 0.61) hue = 8;
      if (glint > 0.46 && lengthwise > 0.62) {
        hue = z < 0.63 ? 10 : 6;
        value *= 1.24;
      }
      if (y === y1) {
        const lit = 0.183 + 0.34 * glint + 0.113 * lengthwise + 0.13 * rand;
        value = ht > 1 ? lit : lit * (num % 2 ? 0.63 : 1.04);
        hue = num % 2 ? 7 : 6;
        mark = ht > 1 ? "=" : "-";
      }
      if (ht >= 4 && y === y2 - 1) {
        value = 0.019 + 0.011 * rand;
        mark = "_";
      }
      if (edge < 1.6) {
        hue = 11;
        value *= 0.72;
      }
      if (ht > 2 && edge < 5 && edge > 1.5 && abs(edge - 3) < 0.57 && y === y1 + 1) {
        mark = "o";
        hue = 2;
        value = 0.6;
      }
      if (x > 0 && y < ranks[0] + 2 && u > 0.69 - 0.24 * rand && num === 0) continue;
      const color = tile(hue, value, idx(mark));
      pier[i] = color;
      G.material[i] = 6;
      G.relief[i] = clamp(1 - abs(u - 0.48) * 2);
      indices.push(i);
    }
  }
  const postR = (z) => max(1.42, min(w * 0.027, h * 0.038) * (0.117 + 0.75 * z));
  function post(z, side) {
    const half = postR(z);
    const x = position(z, side) + side * (half + 0.0031 * w);
    const y = height(z),
      length = (0.031 + z * (tall ? 0.203 : 0.243)) * h;
    const y0 = y - length;
    return { x, y, y0, half, z, side, hook: y0 + length * 0.245 };
  }
  const rails = [-1, 1].map((side) =>
    [0.001, 0.086, 0.238, 0.502, 0.935, 1.58].map((z) => post(z, side)),
  );
  // Slender hanging hemp rope, drawn behind the pile that carries it.
  G.fix((g) => {
    g.save();
    g.scale(scale, scale);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const measure = min(h / 790, w / 1075);
    const pitch = max(0.92, measure * 1.72);
    for (let side of [-1, 1]) {
      let start = position(0, side),
        finish = position(1, side);
      thread(g, start, end, finish, bottom, 0, 1.26 * pitch, "#14110f", 0.92);
      thread(g, start, end - 0.8, finish, bottom - 1.6, 0, pitch, "#e1bd88", 0.78, 1);
      thread(g, start, end + 1, finish + side * pitch * 2, bottom, 0, pitch, "#765136", 0.76, 1);
    }
    for (const row of rails) {
      for (let j = 0; j < row.length - 1; j++) {
        const p = row[j],
          q = row[j + 1];
        if (j === row.length - 2) {
          q.x = position(1.85, p.side);
          q.hook = h * 1.1;
        }
        let size = max(0.7, pitch * (0.55 + 0.118 * j));
        const drop = h * (0.004 + 0.0038 * j + 0.0016 * j * j);
        thread(
          g,
          p.x,
          p.hook + size * 1.55,
          q.x,
          q.hook + size * 1.55,
          drop,
          size * 1.59,
          "#0a0909",
          1,
        );
        thread(
          g,
          p.x,
          p.hook + 0.87 * size,
          q.x,
          q.hook + 0.87 * size,
          drop,
          size * 1.28,
          "#826243",
          0.74,
        );
        thread(g, p.x, p.hook, q.x, q.hook, drop, size, "#ffe0ab", 0.94, 1);
      }
    }
    function pile(p) {
      const { x, y, y0, half, z, side, hook } = p;
      const low = y + max(3, half * 1.29),
        steps = max(3, ceil((2 * half) / pitch));
      const step = (2 * half) / steps,
        twist = half * 0.036 * side;
      const midy = (low + y0) * 0.5;
      g.fillStyle = "#100f0e";
      g.globalAlpha = 0.96;
      g.fillRect(x - half, y0, 2 * half, low - y0);
      g.font = "bold " + step * 2.35 + "px Consolas, monospace";
      for (let j = 0; j < steps; j++) {
        const f = j / (steps - 1);
        const col =
          j === 0
            ? "#fed4a0"
            : j === 1
              ? "#bd8b62"
              : f < 0.45
                ? "#9d724d"
                : f < 0.71
                  ? "#66503c"
                  : j === steps - 1
                    ? "#795839"
                    : "#473424";
        let weight = 0.55 + 0.43 * seed();
        for (let b = y0; b < low; b += step * 1.16) {
          let px = x - half + step * (0.5 + j) + (twist * (b - midy)) / (low - y0);
          g.fillStyle = col;
          g.globalAlpha = clamp((0.59 + 0.47 * seed()) * weight * smooth(low + pitch, y + pitch, b));
          let mark = seed() > 0.61 ? "!" : seed() > 0.41 ? "|" : seed() > 0.5 ? "#" : ":";
          g.fillText(mark, px, b, step * 1.37);
        }
      }
      const size = max(0.74, min(pitch * 1.4, half * 0.29));
      thread(g, x - half, y0, x + half, y0, -0.093 * half, size, "#f8d3a6", 1);
      if (z < 0) return;
      for (let row = -1; row <= 1; row++)
        thread(
          g,
          x - half - size * 0.52,
          hook + row * size * 1.32,
          x + half + size * 0.52,
          hook + row * size * 1.32,
          0.132 * half,
          size,
          row === -1 ? "#ffe9c3" : "#ab815c",
          0.97,
          1,
        );
      if (z > 0.11 && z < 1.17) {
        g.fillStyle = "#bc9767";
        g.globalAlpha = 0.8;
        g.font = "bold " + max(pitch * 3, half * 0.76) + "px Consolas,monospace";
        g.fillText("o", x - side * half * 0.54, hook, half * 0.68);
      }
    }
    for (let k = 0; k < 2; k++) {
      let z = -0.047 - 0.053 * k;
      for (let s of [-1, 1]) {
        const p = post(z, s);
        pile(p);
        thread(
          g,
          p.x - 3 * pitch,
          p.y + 4 * pitch,
          p.x + 3 * pitch,
          p.y + 4 * pitch,
          0,
          pitch,
          "#dfba8e",
          0.58,
          1,
        );
      }
    }
    for (const row of rails) for (const p of row) if (p.z < 1.22) pile(p);
    g.restore();
  });
  G.upperEdge((g) => {
    const pitch = max(0.95, min(h / 711, w / 800) * 1.46);
    for (const row of rails)
      for (let i = 0; i < row.length - 1; i++) {
        const p = row[i],
          q = row[i + 1];
        const drop = h * (0.004 + 0.0038 * i + 0.0016 * i * i);
        const width = max(0.75, pitch * (0.55 + 0.118 * i));
        thread(g, p.x, p.hook - width, q.x, q.hook - width, drop, width * 1.18, "#fff", 0.69, 1);
        const cap = max(0.64, min(1.37 * pitch, p.half * 0.33));
        for (let k = 0; k < max(2, round(1 + p.half * 0.17)); k++) {
          const ext = p.half * (k === 0 ? 1.06 : 0.92);
          thread(
            g,
            p.x - ext,
            p.y0 - k * cap,
            p.x + ext,
            p.y0 - k * cap,
            -0.11 * p.half,
            cap * 1.5,
            "#fff",
            0.988,
          );
        }
      }
  });
  const plants = [];
  for (let k = 0; k < (tall ? 76 : 190); k++) {
    let left = seed() > 0.237,
      u = pow(seed(), 1.4);
    const y = h * (0.853 + 0.29 * seed());
    let x = left ? (tall ? 0.269 : 0.265) * u : 1 - (tall ? 0.041 : 0.122) * u;
    const size = h * (0.057 + 0.173 * seed()) * pow(1 - u * 0.73, 1.2);
    if (x * w > position(0.787, -1) - size * 0.18 && x * w < position(0.921, 1) + size * 0.19) continue;
    plants.push([w * x, y, size, 0.7 + 0.28 * seed()]);
  }
  const reeds = breeze(G, plants, 120626, true);
  const lights = makeFireflies(
    G,
    Array.from({ length: 18 }, () => [seed() * 0.32, 0.4 + 0.5 * seed(), seed(), seed(), seed()]),
  );
  return {
    rails,
    top: end,
    position,
    height,
    render() {
      for (let j = 0; j < indices.length; j++) {
        let i = indices[j];
        cells[i] = pier[i];
      }
    },
    detail(a) {
      reeds(a);
      lights(a);
    },
  };
}

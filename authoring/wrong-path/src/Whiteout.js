// Negative space makes the road. It narrows around its two bends and
// disappears completely at the pass, where the nearest fog bank crosses.
function makePass(grid) {
  const { width: w, height: h, sx, sy, rows: R, cols: C, cells, put, tall, short } = grid;
  const seed = rng(413136),
    N = C * R;
  const values = new Float32Array(N),
    tones = new Uint8Array(N),
    mode = new Uint8Array(N);
  const vari = Float32Array.from({ length: N }, () => seed());
  const sheet = new Uint32Array(N),
    fog = [],
    grass = [];
  const start = tall ? 0.463 : 0.443;
  const line = (y) => clamp((y / R - start) / (1 - start));
  const fstop = tall ? 0.518 : 0.506;
  function course(z) {
    return (
      fstop -
      (tall ? 0.249 : 0.223) * z +
      0.029 * (1 - z) * sin(11.9 * z + 0.6) +
      (tall ? 0.146 : 0.12) * sin(10.49 * z - 1.42) * pow(z, 0.43)
    );
  }
  const breadth = (z) => 0.003 + pow(z, 1.45) * (tall ? 0.171 : 0.119);
  const high = new Float32Array(C),
    middle = new Float32Array(C),
    rim = new Float32Array(C);
  let numbers = surface(C * 3, R * 3),
    brush = numbers.getContext("2d", { willReadFrequently: true });
  const txtHeight = min(h * 0.145, w * 0.19),
    title = "404",
    midY = h * (tall ? 0.234 : 0.212);
  brush.save();
  brush.scale(3 / sx, 3 / sy);
  brush.font = "italic 400 " + txtHeight * 1.52 + 'px Georgia, "Times New Roman",serif';
  brush.textAlign = "center";
  brush.textBaseline = "alphabetic";
  brush.fillStyle = "#000";
  const im = brush.measureText(title);
  // The old-style zero is shorter than the fours in some serif fonts.
  const zero = brush.measureText("0");
  const vertical = txtHeight / (im.actualBoundingBoxAscent + im.actualBoundingBoxDescent);
  grid.zero = {
    x: w * 0.489 + 1.02 * (zero.actualBoundingBoxRight - zero.actualBoundingBoxLeft) * 0.5,
    y:
      midY +
      vertical *
        (im.actualBoundingBoxAscent -
          im.actualBoundingBoxDescent -
          zero.actualBoundingBoxAscent +
          zero.actualBoundingBoxDescent) *
        0.5,
    r: min(
      (zero.actualBoundingBoxAscent + zero.actualBoundingBoxDescent) * vertical * 0.312,
      zero.width * 0.315,
    ),
  };
  brush.translate(w * 0.489, midY);
  brush.scale(1.02, txtHeight / (im.actualBoundingBoxAscent + im.actualBoundingBoxDescent));
  brush.fillText(title, 0, (im.actualBoundingBoxAscent - im.actualBoundingBoxDescent) / 2);
  brush.restore();
  const type = brush.getImageData(0, 0, C * 3, R * 3).data;

  for (let x = 0; x < C; x++) {
    const u = (x + 0.5) / C,
      side = 2 * abs(0.51 - u);
    const broken = 0.014 * sin(37.8 * u) + 0.033 * (fbm(36.4 * u, 13) - 0.5);
    high[x] =
      0.413 -
      0.164 * pow(side, 1.25) -
      0.026 * sin(10.3 * u + 0.61) +
      0.174 * (fbm(7.7 * u, 12) - 0.5) +
      broken;
    middle[x] =
      0.468 -
      0.103 * pow(side, 1.42) -
      0.023 * sin(11.9 * u + 0.34) +
      0.104 * (fbm(7.41 * u, 27) - 0.5) +
      broken * 0.31;
    rim[x] =
      start +
      0.121 * pow(abs(u - fstop) * 2, 1.7) +
      (0.102 * (fbm(8 * u, 35) - 0.5) + 0.028 * sin(14 * u)) * smooth(0.04, 0.4, abs(u - fstop));
  }

  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x,
        u = (x + 0.5) / C,
        v = (y + 0.5) / R,
        side = 2 * abs(0.51 - u),
        z = line(y + 0.5);
      let speed = 0.002,
        c = 0,
        k = 0;
      let tiny = vari[i];
      const a = high[x],
        b = middle[x],
        g = rim[x];
      let longitude = abs(u - fstop) * 2;
      const delta = v - a;
      const score = fbm(16 * u, 8 * v);
      if (v > a) {
        const foggy = clamp(1 - (v - a) * 5.97);
        // Fine seams of light cross the distant face of the mountain.
        let seam = 0.5 + 0.5 * cos(u * 95 + v * 22 + 5.7 * fbm(11 * u + v * 8, v * 39));
        let scree = fbm(62 * u - 26 * v, 56 * v);
        let sunlight = high[max(0, x - 3)] - a;
        const light = clamp(0.6 + sunlight * 8);
        speed = clamp(
          foggy *
            (0.13 + 0.28 * light + 0.19 * score + 0.12 * scree) *
            (0.48 + 0.48 * longitude) *
            (0.69 + tiny * 0.52),
        );
        if (seam > 0.62 && scree + light > 1.16) speed *= 0.56;
        c = 9;
        k = 3;
      }
      if (v > b) {
        const mist = clamp(1 - (v - b) * 5.7);
        speed =
          (0.18 + 0.36 * fbm(10 * u, 14 * v)) * mist * (0.43 + 0.75 * longitude) * (0.59 + tiny * 0.55);
        c = 0;
        k = 4;
      }
      if (v > g) {
        const f = 0.68 * fbm(9 * u, 4 * v) + 0.32 * fbm(27 * u, 43 * v);
        let dist = u - course(z),
          wide = breadth(z),
          rel = abs(dist) / wide;
        let grassiness = 0.5 * fbm(44 * u, 71 * v) + 0.5 * tiny;
        let shade = clamp(0.14 + 0.55 * f + 0.157 * grassiness + 0.064 * sin(v * 37 + u * 5));
        grid.relief[i] =
          0.41 * (shade - 0.5) +
          0.46 * (f - 0.5) +
          0.46 * bell((v - g) / 0.18) -
          0.74 * bell((rel - 1.09) / 0.34) -
          0.23 * z;
        let rut =
          0.027 + (rel > 0.74 && tiny > 0.43 ? 0.12 : 0) + tiny * 0.159 + pow(grassiness, 3) * 0.14;
        let amount = smooth(-0.04, 0.28, z + 0.04);
        speed = amount * mix(rut, shade, smooth(0.79, 1.21, rel + 0.08 * noise(x, y)));
        k = rel > 1 ? 4 : 1;
        c = rel > 1 ? (u > 0.52 ? 8 : 1) : 7;
        if (rel > 1) {
          const meadow = clamp((0.55 + 0.7 * tiny) * (0.61 + 0.51 * f));
          speed *= meadow;
          if (tiny > 0.8 && speed > 0.23) c = 7;
          if (dist > 0 && dist < 0.112 + wide) speed *= 1.13;
          if (longitude > 0.8) speed *= 0.86;
          speed *= 0.84 + 0.19 * sin(12 * u + 4 * v) + 0.078 * noise(31 * u, 32 * v);
          if (z > 0.52 && tiny > 0.986 && rel > 1.3) c = 3;
        } else {
          speed *= 0.32 + 0.51 * z;
          if (rel < 0.55 && tiny < 0.51) speed = 0;
          if (z < 0.16) speed *= 0.05;
        }
        if (rel > 1.01 && rel < 1.17) {
          speed = min(1, speed + 0.24 * amount);
          c = 6;
          k = 3;
        }
      }
      if (v >= start - 0.008 && v < 0.565 && z >= 0) {
        const dist = abs(u - course(z));
        if (dist < max(1.3 / C, breadth(z))) speed *= 0.1;
      }
      const position = (y * 3 * C * 3 + x * 3) * 4 + 3;
      let opacity = 0;
      if (abs(h * v - midY) < txtHeight * 0.72) {
        for (let j = 0; j < 3; j++)
          for (let k = 0; k < 3; k++) opacity += type[position + (j * C * 3 + k) * 4];
        opacity /= 2295;
        if (opacity > 0.084) {
          speed = 0.27 + 0.77 * opacity + 0.04 * tiny;
          c = 2;
          k = 2;
        }
      }
      tones[i] = c;
      values[i] = speed;
      mode[i] = k;
      grid.material[i] =
        opacity > 0.084 ? 0 : v > g ? (abs(u - course(z)) < breadth(z) ? 2 : 1) : v > a ? 3 : 4;
    }
  const trees = [];
  const planting = rng(47061),
    scale = tall ? 0.67 : 1;
  // Place the background trees directly on the sloping contours, giving
  // each stand its own spacing and height and keeping the pass open.

  // Distant treelines form a continuous edge rather than a row of icons.
  const woody = Array.from({ length: C }, (_, x) => {
    const u = (x + 0.5) / C;
    const seed0 = fbm(36 * u, 6);
    return (0.056 * seed0 + 0.017 * planting()) * scale * smooth(0.115, 0.305, abs(u - 0.48));
  });
  for (let x = 0; x < C; x++) {
    const horizon = middle[x],
      top = horizon - 0.6 * woody[x],
      spread = max(0.008, woody[x] * 1.62);
    const length = round((horizon + 0.093) * R);
    for (let y = max(0, floor(top * R)); y < length; y++) {
      const i = y * C + x,
        depth = (y + 0.5) / R - top;
      const power = clamp(0.19 + 0.11 * vari[i] + 0.051 * noise((17 * x) / C, (43 * y) / R));
      const tree =
        power * (0.35 + 0.65 * smooth(0, 0.27, abs(x / C - 0.5))) * smooth(spread * 1.77, 0, depth);
      if (values[i] < tree) {
        values[i] = tree;
        tones[i] = 1;
        mode[i] = 4;
      }
    }
  }
  for (let k = 0; k < min(58, w * 0.06); k++) {
    let t = planting();
    if (abs(t - 0.483) < 0.19) continue;
    const y = middle[min(C - 1, floor(t * C))];
    const size = (0.019 + 0.039 * planting()) * scale;
    trees.push([t, y + 0.45 * size, size, 0.072 + 0.059 * planting(), 0, 0.131]);
  }
  for (const [x, size, op] of [
    [0.013, 0.187, 0.48],
    [0.055, 0.097, 0.63],
    [0.083, 0.177, 0.66],
    [0.115, 0.102, 0.41],
    [0.144, 0.231, 0.99],
    [0.167, 0.098, 0.68],
    [0.195, 0.128, 0.75],
    [0.227, 0.089, 0.58],
    [0.244, 0.068, 0.51],
    [0.289, 0.039, 0.41],
    [0.81, 0.058, 0.34],
    [0.864, 0.072, 0.46],
    [0.948, 0.081, 0.43],
    [0.984, 0.105, 0.51],
  ]) {
    const column = min(C - 1, floor(x * C));
    const y = max(rim[column], 0.529 - 0.051 * smooth(0.05, 0.4, x));
    const edge = y + 0.024 + size * 0.082;
    const treeH = size * scale;
    trees.push([x, edge, treeH, op, x < 0.5 ? 1 : -1, 0.145 + 0.049 * planting()]);
    const width = ceil((treeH * h * 0.359) / sx);
    for (let j = -width; j <= width; j++) {
      const xx = column + j;
      if (xx < 0 || xx >= C) continue;
      for (let d = -1; d < ceil(0.019 * R); d++) {
        let yy = floor(edge * R + d - ((0.34 * abs(j) * sy) / sx) * 0.2);
        let i = yy * C + xx;
        const shade = op * bell(j / (width * 0.53)) * bell((d - 1) / (0.011 * R));
        values[i] = min(0.79, values[i] + (0.34 + 0.2 * vari[i]) * shade);
        tones[i] = 8;
        mode[i] = 3;
      }
    }
  }
  pineLayer(grid, trees, 42571);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x,
        u = x / C,
        v = y / R,
        side = abs(u - 0.48);
      sheet[i] = density(tones[i], values[i], mode[i], vari[i]);
      if (v > 0.274 && v < 0.663 && values[i] > 0.014) {
        let fac = bell((v - 0.453 - 0.029 * sin(u * 5.7)) / 0.094) * smooth(0.54, 0.054, side);
        let far = 0.43 * bell((v - 0.42 - 0.024 * sin(u * 11)) / 0.117);
        let strength = (far + fac) * smooth(0.313, 0.392, v);
        if (strength > 0.019) {
          let spin = u * 9.37 + v * 21.62 + 1.6 * fbm(4 * u, 27 * v),
            swirl = v * 54 - u * 12 + 1.1 * noise(4 * u, 45 * v);
          fog.push({ i, v, strength, cs: cos(spin), ss: sin(spin), cs2: cos(swirl), ss2: sin(swirl) });
        }
      }
    }
  const field = rng(4112);
  for (let i = 0; i < min(910, 0.64 * w); i++) {
    const x = field(),
      y = 0.57 + 0.524 * sqrt(field()),
      z = line(y * R);
    let dist = abs(x - course(z));
    if (dist < breadth(z) + 0.014 || y < rim[floor(x * C)]) continue;
    let ht = h * (0.011 + z * z * (0.026 + 0.11 * field())) * pow(0.35 + abs(x - 0.46), 0.6);
    grass.push([x * w, y * h, ht, 0.48 + 0.39 * field()]);
  }
  const stalks = breeze(grid, grass, 5103);
  const blooms = makeFlowers(grid, course, breadth, line);
  function render(a) {
    cells.set(sheet);
    const s = sin(a),
      c = cos(a),
      s2 = sin(2 * a),
      c2 = cos(2 * a);
    for (let j = 0; j < fog.length; j++) {
      const p = fog[j],
        i = p.i;
      const t = 0.42 + 0.31 * (p.cs * s - p.ss * c) + 0.19 * (p.cs2 * c2 + p.ss2 * s2);
      const v = values[i] * clamp(1 - p.strength * t);
      cells[i] = density(tones[i], v, mode[i], vari[i]);
    }
  }
  return {
    render,
    detail(a) {
      stalks(a);
      blooms(a);
    },
  };
}
// Four or five creased petals around a dark seed head. Print profiles in
// several sizes, and bend them from the foot rather than sliding the heads.
function makeFlowers(G, course, breadth, line) {
  const { width: w, height: h, scale, ctx, tall, short } = G;
  const seed = rng(50913);
  const poppies = [];
  const red = ["#c94427", "#b7331d", "#b01e11", "#d55630", "#932013"];
  const pitch = min(3, scale * 1.67);
  const dark = "#431914";
  function floret(p) {
    const { size: d, stem, slant } = p;
    const height = d * 0.93 + stem,
      imgW = d * 1.69 + abs(slant) * 2;
    const ink = layer(imgW, height, pitch),
      g = ink.pen;
    const x = imgW * 0.5,
      y = d * 0.57;
    const r = max(0.56, min(1.9, d / 17));
    const root = x - slant;
    // Arc and side leaves are built from short, direction-sensitive strokes.
    for (let i = 0; i < 2; i++) {
      const dx = i * r * 0.54;
      thread(g, root + dx, stem + y, x + dx, y, 0, r, i ? "#6a5a42" : "#362e1a", 0.91);
    }
    g.font = "bold " + r * 2.15 + "px Consolas, monospace";
    for (let b = 0; b < 3; b++) {
      let f = 0.27 + 0.163 * b + seed() * 0.102;
      let ox = mix(x, root, f),
        oy = y + f * stem;
      let side = (b + p.variant) % 2 === 0 ? 1 : -1;
      let len = d * (0.26 + 0.26 * seed());
      g.fillStyle = seed() > 0.55 ? "#55462c" : "#3e422c";
      g.globalAlpha = 0.91;
      for (let j = 0; j < len; j += r * 0.68) {
        let u = j / len,
          breadth = sin(PI * u) * 0.158 * len;
        let top = oy - (0.59 * u + 0.13 * sin(PI * u)) * len;
        for (let q = -breadth; q <= breadth + 0.1; q += r * 0.9)
          g.fillText(q > 0 ? "v" : side > 0 ? "/" : "\\", ox + side * j, top + q, r * 1.28);
      }
    }
    const tilt = p.tilt;
    const unit = max(0.53, min(1.94, d / 16.8));
    g.font = "bold " + unit * 2.17 + "px Consolas, monospace";
    const leaves = seed() > 0.36 ? 5 : 4;
    for (let part = 0; part < leaves; part++) {
      let a = (part / leaves) * TAU + tilt;
      let px = x + d * 0.22 * cos(a),
        py = y + d * (0.175 * sin(a) - 0.082);
      const wide = d * (0.285 + 0.093 * seed()),
        high = d * (0.204 + 0.087 * seed());
      const hue = red[(part + p.variant) % red.length];
      const crease = seed() * TAU;
      for (let i = -1; i < 1; i += (unit * 0.82) / high)
        for (let j = -1; j < 1; j += (unit * 0.81) / wide) {
          let len = i * i + j * j;
          const ux = px + j * wide,
            uy = py + i * high;
          const ruffle = 0.096 * sin(9 * i + crease) + 0.061 * sin(15 * j + 0.3) + 0.042 * seed();
          if (len > 1 + ruffle) continue;
          let lit = clamp(0.19 + 0.64 * seed() + 0.17 * cos(3 * j + crease));
          let ch = lit < 0.26 ? "#" : lit < 0.48 ? "W" : lit < 0.71 ? "M" : lit < 0.87 ? "O" : "%";
          const edge = len > 0.817 + ruffle;
          g.fillStyle = edge ? "#872310" : lit > 0.82 ? "#df613b" : hue;
          g.globalAlpha = clamp(0.89 + 0.18 * seed());
          g.fillText(edge ? (j > 0 ? "\\" : "/") : ch, ux, uy, unit * 1.26);
        }
    }
    let cx = x + 0.071 * d * sin(tilt),
      cy = y - 0.033 * d;
    for (let row = -d * 0.139; row <= d * 0.117; row += unit * 0.77)
      for (let col = -d * 0.153; col <= d * 0.153; col += unit * 0.8) {
        if (sq(row) + 0.69 * sq(col) > sq(d * 0.105) * (0.77 + 0.84 * seed())) continue;
        g.fillStyle = seed() > 0.18 ? "#291b13" : dark;
        g.globalAlpha = 1;
        g.fillText(seed() > 0.52 ? "@" : "#", cx + col, cy + row, unit * 1.22);
      }
    for (let j = 0; j < 11; j++) {
      let a = (j * TAU) / 11;
      g.fillStyle = j % 3 ? "#3e2218" : "#ffc35c";
      g.fillText(j % 2 ? "*" : "+", cx + d * 0.127 * cos(a), cy + d * 0.099 * sin(a), unit);
    }
    return { ...ink, dx: root, dy: y + stem };
  }

  const chosen = [];
  function add(x, y, d, stem, slant, priority = false) {
    const px = x * w,
      py = y * h,
      tip = py - stem;
    const z = line(y * G.rows);
    const mid = line((y - stem / h) * G.rows);
    if (!priority) {
      if (
        abs(x - course(z)) < breadth(z) + 0.014 ||
        abs(x + slant / w - course(mid)) < breadth(mid) + (d * 0.59) / w
      )
        return;
      if (abs(x - 0.75) < (tall ? 0.272 : 0.17) && abs(tip / h - (tall ? 0.699 : 0.657)) < 0.092)
        return;
      if (abs(px + slant - 0.758 * w) < 0.5 * d + 0.018 * w + stem * 0.08 && tip > h * 0.59) return;
      if (tip < h * (0.559 + abs(x - 0.5) * 0.084)) return;
      if (y < 0.67 && abs(x - 0.49) < 0.137) return;
      if (chosen.some((k) => Math.hypot(k.x - px - slant, k.y - tip) < (k.d + d) * 0.81)) return;
    }
    chosen.push({ x: px + slant, y: tip, d });
    const p = {
      x: px,
      y: py,
      stem,
      size: d,
      slant,
      tilt: seed() * 2.2,
      variant: floor(seed() * red.length),
      phase: 10 * x + seed() * 1.23,
    };
    p.art = floret(p);
    poppies.push(p);
  }
  const fixed = tall
    ? [
        [0.095, 0.94, 0.045, 0.147, 0.22],
        [0.854, 0.995, 0.078, 0.164, 0.13],
        [0.624, 0.895, 0.064, 0.109, 0.33],
        [0.954, 1.062, 0.083, 0.162, -0.14],
        [0.485, 0.818, 0.037, 0.086, -0.36],
        [0.227, 0.74, 0.032, 0.069, -0.46],
        [0.654, 0.668, 0.026, 0.067, 0.14],
      ]
    : [
        [0.076, 0.923, 0.057, 0.168, -0.38],
        [0.119, 0.99, 0.043, 0.125, 0.32],
        [0.538, 1.008, 0.062, 0.197, 0.38],
        [0.659, 0.968, 0.043, 0.123, -0.33],
        [0.852, 0.954, 0.071, 0.172, 0.31],
        [0.915, 1.052, 0.049, 0.169, -0.47],
        [0.962, 0.891, 0.049, 0.127, 0.27],
        [0.444, 0.783, 0.032, 0.102, -0.24],
        [0.222, 0.713, 0.025, 0.089, 0.42],
        [0.603, 0.72, 0.035, 0.086, 0.2],
      ];
  for (let [x, y, d, stem, lean] of fixed) {
    let size = tall ? w * d : h * d;
    add(x, y, size, h * stem, size * lean, true);
  }
  for (let i = 0; i < (tall ? 31 : 85); i++) {
    let x = seed(),
      y = 0.588 + 0.431 * seed(),
      z = (y - 0.58) / 0.44;
    const size = (tall ? w : h) * 0.012 * (0.78 + z * z * 2.6) * (0.58 + 0.84 * seed());
    let stem = min(0.15 * h, size * (1.84 + seed() * 2.43));
    add(x, y, size, stem, size * (seed() - 0.5) * 1.12);
  }
  poppies.sort((a, b) => a.y - b.y);
  const live = [];
  const far = layer(w, h * 0.44, scale);
  const p = far.pen;
  p.save();
  p.translate(0, -h * 0.56);
  let i = 0;
  for (const f of poppies) {
    f.start = 0.76 * frac(i++ * 0.618);
    if (f.size > (tall ? 12 : 19)) {
      live.push(f);
      continue;
    }
    f.art.draw(p, f.x - f.art.dx, f.y - f.art.dy);
  }
  p.restore();
  return (a) => {
    let amount = season.poppies;
    if (amount < 0.004) return;
    ctx.save();
    ctx.globalAlpha = smooth(0.03, 0.93, amount) * 0.81;
    if (ctx.globalAlpha > 0.003) ctx.drawImage(far.img, 0, round(h * 0.56 * scale));
    for (const p of live) {
      let reveal = smooth(p.start, p.start + 0.225, amount);
      if (reveal <= 0.002) continue;
      const { art, x, y, phase } = p;
      let gust =
        0.055 * sin(3 * a + phase) + 0.023 * sin(5 * a + phase * 1.46) + 0.017 * cos(a + phase * 3.1);
      const magnitude = scale * (0.48 + 0.52 * reveal);
      const c = cos(gust) * magnitude,
        s = sin(gust) * magnitude;
      ctx.globalAlpha = reveal;
      ctx.setTransform(c, s, -s, c, x * scale, y * scale);
      art.draw(ctx, -art.dx, -art.dy);
    }
    ctx.restore();
  };
}

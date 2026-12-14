// The link's visible word is four hand-lettered, fixed-width ASCII matrices.
// Its HTML label stays available for text mode, keyboard and screen readers.
const letters = [
  [
    "+##+   +##+",
    " ||     || ",
    " |#     |# ",
    " |#     |# ",
    " |#=====#| ",
    " |#-----#| ",
    " |#     |# ",
    " |#     |# ",
    " ||     || ",
    "+#%+   +#%+",
  ],
  [
    "         ",
    "         ",
    "         ",
    "  .===.  ",
    " /#' '#\\ ",
    "|#     #|",
    "|#     #|",
    "|#     #|",
    " \\#. .#/ ",
    "  '==='  ",
  ],
  [
    "             ",
    "             ",
    "             ",
    "##.==. .==.  ",
    " #/' '#/' '#.",
    " #|   #|   #|",
    " #|   #|   #|",
    " #|   #|   #|",
    " #|   #|   #|",
    "+#%+ +#%+ +#%",
  ],
  [
    "         ",
    "         ",
    "         ",
    "  .===.  ",
    " /#' '#\\ ",
    "|#     #|",
    "|#======/",
    "|#       ",
    " \\#.  ./ ",
    "  '===/  ",
  ],
];
function makeSign(G) {
  const { width: w, height: h, tall, short, ctx, scale } = G;
  const slim = w / h < 1.17;
  const sw = slim
    ? min(w * (lake ? 0.404 : 0.422), max(158, min(237, h * 0.205)))
    : min(w * 0.294, max(short ? 139 : 169, min(312, h * 0.306, w * 0.197)));
  const sh = sw * 0.27;
  const x0 = lake
    ? max(0.5 * sw + max(14, w * 0.034), w * (slim ? 0.247 : 0.213))
    : min(w - 0.5 * sw - max(14, w * 0.034), w * (slim ? 0.741 : paper ? 0.756 : 0.716));
  const y0 = h * (lake ? (tall ? 0.647 : 0.661) : paper ? (tall ? 0.699 : 0.657) : tall ? 0.683 : 0.65);
  const angle = lake ? -0.043 : paper ? -0.071 : -0.058;
  const box = { x: x0, y: y0, w: sw * 1.03, h: max(52, sh + sw * abs(angle) + 5) };
  const random = rng(27816);
  const bark = paper
    ? ["#211f18", "#53432f", "#866e52", "#b8a589", "#fff5dc"]
    : lake
      ? ["#080909", "#281a12", "#71492c", "#bc8861", "#ffdb9a"]
      : ["#0e0e0c", "#292319", "#675239", "#ad855a", "#ffe2a6"];
  const base = paper ? "#f8f2e7" : "#110f0d";
  const high = paper ? "#4c3525" : "#e3b784";
  const arrow = paper ? "#b4361c" : "#ff9361";
  const ink = paper ? "#8a1f0b" : "#fff3d8";
  const bright = paper ? "#300f06" : "#ffb378";
  const activeInk = paper ? "#68290d" : "#fff4d7";
  const resolution = max(2.4, scale * 1.22);
  const pixel = 1 / resolution;
  const dim = (width, height) => {
    const c = surface(ceil(width * resolution), ceil(height * resolution));
    const b = c.getContext("2d");
    b.scale(resolution, resolution);
    b.textAlign = "center";
    b.textBaseline = "middle";
    return [c, b];
  };
  const paint = (g, font) => {
    g.font = "bold " + font + "px Consolas, Menlo, monospace";
  };
  const char = (g, x, y, ch, c, a = 1, span = sw) => {
    g.fillStyle = c;
    g.globalAlpha = clamp(a);
    g.fillText(ch, x, y, span);
  };
  // Split, slightly leaning post. Its foot is broken up by grass in front.
  const postH = h - y0,
    postW = sw * 0.19;
  const [stick, wood] = dim(postW, postH + sh);
  const pc = postW * 0.57;
  const postBottom = postH * (lake ? 1.09 : paper ? 0.94 : 1.04);
  wood.translate(pc, sh * 0.5);
  const lean = lake ? -0.041 : -0.03;
  const rr = sw / 86,
    dy = rr * 1.38;
  paint(wood, dy * 1.25);
  for (let y = -sh * 0.64; y < postBottom; y += dy) {
    let k = (y + sh * 0.64) / (postBottom + sh * 0.64);
    let heel = smooth(0.99, 0.78, k);
    for (let j = -3; j <= 3; j++) {
      let x = y * lean + j * rr,
        t = random();
      let code =
        y < -sh * 0.6 ? "=" : t < 0.08 ? ":" : t < 0.21 ? "!" : t < 0.72 ? "|" : t < 0.87 ? "#" : "1";
      let light = j === -3 ? 3 : j === -2 ? 2 : j < 1 ? (t > 0.74 ? 2 : 1) : j === 3 ? 2 : 1;
      let a = (0.7 + 0.3 * t) * heel * (0.46 + 0.54 * smooth(0.0, 0.21, k));
      wood.globalAlpha = heel * (paper ? 0.88 : 0.97);
      wood.fillStyle = paper ? "#d7c6ae" : "#100f0d";
      wood.fillRect(x - rr * 0.53, y - dy * 0.54, rr * 1.08, dy * 1.09);
      char(wood, x, y, code, bark[paper ? max(0, 3 - light) : light], a, rr * 1.19);
    }
  }
  for (let j = 0; j < 20; j++) {
    const x = postBottom * lean + (random() - 0.5) * postW * 0.66;
    const count = 1 + floor(10 * random());
    const bend = (random() - 0.5) * 1.12;
    for (let y = 0; y < count; y++)
      char(
        wood,
        x + y * rr * bend,
        postBottom - y * dy,
        bend < -0.15 ? "\\" : bend > 0.15 ? "/" : "|",
        paper ? bark[1] : bark[3],
        0.24 + 0.32 * random(),
      );
  }
  const margin = sw * 0.032;
  const [board, face] = dim(sw + 2 * margin, sh + 2 * margin);
  face.translate(margin, margin);
  const edges = [
    [0, sh * 0.5],
    [sw * 0.146, 0],
    [sw * 0.999, 0],
    [sw, sh * 0.41],
    [sw * 0.984, sh * 0.43],
    [sw * 0.997, sh * 0.458],
    [sw, sh * 0.974],
    [sw * 0.657, sh * 0.988],
    [sw * 0.644, sh * 0.976],
    [sw * 0.623, sh],
    [sw * 0.151, sh],
  ];
  function shape(o = 0) {
    face.beginPath();
    edges.forEach(([x, y], j) => (j ? face.lineTo(x, y + o) : face.moveTo(x, y + o)));
    face.closePath();
  }
  shape(rr * 0.92);
  face.fillStyle = paper ? "#9b8a70" : "#070605";
  face.fill();
  shape();
  face.fillStyle = base;
  face.fill();
  face.save();
  face.clip();
  const cols = 98,
    rows = 20,
    tw = sw / cols,
    th = sh / rows;
  paint(face, th * 1.23);
  for (let row = 0; row < rows; row++)
    for (let j = 0; j < cols; j++) {
      const x = (j + 0.5) * tw,
        y = (row + 0.5) * th;
      const val = random(),
        grain = fbm(j * 0.102, row * 1.47);
      const edge = min(row, rows - row - 1, j * 0.97 - abs(row - 9.5) * 1.48, cols - 1 - j);
      const op = (0.2 + 0.8 * grain) * (0.29 + 0.71 * val) * (0.11 + 0.58 * smooth(5, 0.4, edge));
      let mark = val > 0.93 ? "~" : val > 0.75 ? ":" : val < 0.17 ? "_" : val < 0.6 ? "-" : "=";
      char(face, x, y, mark, high, op, tw * 1.08);
    }
  face.restore();
  for (let side of [-1, 1]) {
    const n = 77;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n;
      const px = sw * (0.147 + u * 0.851),
        py = side < 0 ? 0.12 * th : sh - 0.46 * th;
      const tone = side < 0 ? 0.77 : 0.43;
      char(face, px, py, random() > 0.84 ? "+" : "=", high, tone + 0.21 * random(), sw * 0.012);
    }
    for (let j = 0; j <= 11; j++) {
      const u = j / 11;
      char(
        face,
        sw * (0.008 + 0.139 * u),
        sh * (0.5 + side * 0.482 * u),
        side > 0 ? "\\" : "/",
        high,
        0.76 + 0.24 * random(),
        sw * 0.015,
      );
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    char(face, sw * 0.995, th * (0.8 + i), i === 8 ? ":" : "|", high, 0.71, tw * 1.2);
  }
  paint(face, sh * 0.193);
  for (let k of [0.263, 0.748]) char(face, sw * 0.947, sh * k, "+", high, 0.88);
  // Staggering the columns by a fraction of a cell adds a hand-cut italic.
  const word = letters[0].map((_, row) => letters.map((g) => g[row]).join(" "));
  const step = (sw * 0.586) / word[0].length,
    leading = step * 1.361;
  const [type, pen] = dim(sw, sh),
    [light, shine] = dim(sw, sh);
  for (const [brush, color] of [
    [pen, ink],
    [shine, bright],
  ]) {
    paint(brush, step * 1.86);
    brush.lineWidth = step * (paper ? 0.158 : 0.124);
    brush.strokeStyle = color;
    brush.lineJoin = "round";
    for (let row = 0; row < word.length; row++)
      for (let col = 0; col < word[row].length; col++) {
        let mark = word[row][col];
        if (mark === " ") continue;
        const dx = sw * 0.304 + step * (col + 0.5 + (4.5 - row) * 0.16);
        let dy = sh * 0.497 + leading * (row - 4.5);
        if (mark === "'") dy += leading * 0.23;
        if (mark === ".") dy -= leading * 0.24;
        brush.strokeText(mark, dx, dy, step * 1.16);
        char(brush, dx, dy, mark, color, 1, step * 1.16);
      }
  }
  const [point, nib] = dim(sw * 0.188, sh * 0.64);
  const shaft = [
    "    /       ",
    "   /        ",
    "  /         ",
    " <==========",
    "  \\         ",
    "   \\        ",
    "    \\       ",
  ];
  const spacing = sw * 0.013;
  paint(nib, spacing * 1.95);
  for (let y = 0; y < shaft.length; y++)
    for (let x = 0; x < shaft[y].length; x++) {
      const c = shaft[y][x];
      if (c === " ") continue;
      const dx = spacing * (x + 1),
        dy = sh * 0.32 + (y - 3) * spacing * 1.1;
      char(nib, dx, dy, c, arrow, 1, spacing * 1.3);
      nib.strokeStyle = arrow;
      nib.lineWidth = spacing * 0.105;
      nib.strokeText(c, dx, dy, spacing * 1.3);
    }
  const [cap, frost] = dim(sw, sh * 0.49);
  const gap = sw * 0.0112;
  paint(frost, gap * 1.92);
  for (let i = 0; i < 75; i++) {
    const x = sw * 0.155 + i * gap;
    const slope = 0.31 + 0.55 * noise(i * 0.106, 22) + 0.172 * random();
    const depth = 1 + round(slope * 3.46);
    for (let j = 0; j < depth; j++) {
      const y = sh * 0.228 - j * gap * 0.757;
      const mark = ["_", "-", "=", ":", "+", "#"][floor(random() * 6)];
      const alpha = 0.76 + 0.24 * random();
      char(frost, x, y, mark, paper ? "#9fb5c6" : "#cedae9", alpha, gap * 1.49);
      if (j === depth - 1) char(frost, x, y, mark, "#ffffff", 0.99, gap * 1.51);
    }
  }
  // A handful of icicles hang from the lower lip. Their thaw follows
  // daylight. A droplet falls under gravity before fading into the grasses.
  const pendants = [];
  for (const at of [0.174, 0.204, 0.291, 0.786, 0.864, 0.955]) {
    const len = 2.99 + 5.88 * random();
    const [tip, icicle] = dim(gap * 5, gap * 10);
    paint(icicle, gap * 2.15);
    for (let j = 0; j < len; j++) {
      const col = j === 0 ? "#" : j < len * 0.27 ? "Y" : j + 1 < len ? "|" : ".";
      const ink = paper ? "#5c7998" : j % 2 ? "#91b7d3" : "#d6ecf9";
      char(icicle, gap * 2.35, gap * (j + 0.41), col, ink, 0.98 - (j / len) * 0.26, gap * 1.34);
      if (j < len * 0.4)
        char(
          icicle,
          gap * 1.65,
          gap * (j + 0.41),
          j === 0 ? "=" : "\\",
          paper ? "#bacfe1" : "#ecf8ff",
          0.7,
          gap * 1.45,
        );
    }
    pendants.push({ tip, len, at, phase: random(), bias: random() * 0.31 });
  }
  function drip(a) {
    const wet = season.thaw * smooth(0.06, 0.43, season.snow) * (0.52 + 0.48 * season.daylight);
    const frost = season.snow * (0.73 + 0.27 * season.thaw);
    if (wet + frost < 0.02) return;
    ctx.save();
    for (let i = 0; i < pendants.length; i++) {
      const k = pendants[i],
        size = smooth(0.087 + k.bias, 0.85 + k.bias, frost + 0.36 * wet);
      const x = k.at * sw;
      if (size < 0.009) continue;
      ctx.globalAlpha = size;
      ctx.drawImage(
        k.tip,
        x - gap * 2.35,
        sh - 0.65 * gap,
        k.tip.width * pixel,
        k.tip.height * pixel * (0.35 + 0.65 * size),
      );
      if (wet < 0.04 || i % 2 === 0) continue;
      const move = frac((a / TAU) * (3 + (i % 3)) + k.phase);
      const progress = clamp((move - 0.265) * 3.65);
      if (progress >= 1) continue;
      const y = sh + gap * k.len * (0.35 + 0.65 * size);
      const drop = sq(progress) * max(33, sh * 1.47);
      const alpha = smooth(0.01, 0.22, move) * smooth(0.99, 0.31, progress) * wet;
      paint(ctx, 2.38 * gap);
      char(
        ctx,
        x + sin(angle) * drop,
        y + drop,
        progress < 0.22 ? "o" : "|",
        paper ? "#526880" : "#d9f3ff",
        alpha,
        gap * 1.56,
      );
    }
    ctx.restore();
  }
  function render(a, focus, pushed) {
    const hot = focus * focus * (3 - 2 * focus);
    const amplitude = sin(4 * a);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(x0, y0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(stick, -pc + sw * 0.046, -sh * 0.5, stick.width * pixel, stick.height * pixel);
    ctx.rotate(angle);
    if (pushed) {
      if (!reduced.matches) {
        ctx.translate(0, 1.3);
        ctx.scale(0.98, 0.98);
      }
    }
    ctx.translate(-sw * 0.5, -sh * 0.5);
    ctx.drawImage(board, -margin, -margin, board.width * pixel, board.height * pixel);
    if (pushed) {
      ctx.save();
      ctx.beginPath();
      edges.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = paper ? "#edd0ab" : "#612d16";
      ctx.globalAlpha = 0.77;
      ctx.fill();
      ctx.restore();
    }
    if (season.snow > 0.001) {
      ctx.save();
      ctx.globalAlpha = smooth(0, 0.74, season.snow);
      ctx.drawImage(cap, 0, -sh * 0.228, cap.width * pixel, cap.height * pixel);
      ctx.restore();
    }
    drip(a);
    const shift = sw * (0.073 - 0.018 * hot + 0.009 * amplitude);
    ctx.drawImage(point, shift, sh * 0.18, point.width * pixel, point.height * pixel);
    ctx.drawImage(type, 0, 0, type.width * pixel, type.height * pixel);
    if (hot > 0.001 || pushed) {
      ctx.globalAlpha = pushed ? 1 : hot * 0.68;
      ctx.drawImage(light, 0, 0, light.width * pixel, light.height * pixel);
      paint(ctx, sw * 0.037);
      for (let j = 0; j < 24; j++)
        char(
          ctx,
          sw * (0.306 + j * 0.0249),
          sh * 0.892,
          pushed ? "=" : "-",
          pushed ? activeInk : arrow,
          pushed ? 1 : clamp(24 * hot - j) * 0.86,
          sw * 0.026,
        );
      if (pushed) {
        paint(ctx, sw * 0.045);
        for (let k = 0; k < 2; k++)
          char(ctx, sw * 0.925, sh * (0.251 + 0.486 * k), "*", activeInk, 1, sw * 0.05);
      }
    }
    ctx.restore();
  }
  return { box, render };
}

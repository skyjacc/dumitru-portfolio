// The road mask follows the actual bends on both the tall and wide maps.
// Let the snow keep two staggered rows of shallow boot marks. They taper
// into the pass and dissolve at different points during the thaw.
function trailMarks(G) {
  const { width: w, height: h, scale, rows: R, cols: C, ctx, tall, material } = G;
  const seed = rng(paper ? 13572 : 19279);
  const track = [];
  for (let y = 0; y < R; y++) {
    let first = -1,
      last = -1;
    for (let x = 0; x < C; x++)
      if (material[y * C + x] === 2) {
        if (first === -1) first = x;
        last = x;
      }
    if (first < 0) continue;
    track.push({
      x: (first + last + 1) * G.sx * 0.5,
      y: (y + 0.5) * G.sy,
      width: (last + 1 - first) * G.sx,
    });
  }
  if (track.length < 10) return () => {};
  const pose = (y) => {
    let w = 0,
      x = 0,
      b = 0;
    for (const p of track) {
      const d = (p.y - y) / max(5, h * 0.013);
      if (abs(d) > 3.6) continue;
      const k = bell(d);
      w += k;
      x += p.x * k;
      b += p.width * k;
    }
    return w > 0 ? { x: x / w, b: b / w } : null;
  };
  const boot = layer(16, 23, max(2, scale)),
    p = boot.pen;
  p.font = "bold 3.4px Consolas, monospace";
  const tread = [
    "  .---. ",
    " /VVVV| ",
    " |####! ",
    "  X==X| ",
    "  iXX/  ",
    "  !\\/   ",
    "        ",
    " /===/  ",
    " |###|  ",
    " `--'   ",
  ];
  for (let y = 0; y < tread.length; y++)
    for (let x = 0; x < tread[y].length; x++) {
      const m = tread[y][x];
      if (m === " ") continue;
      const u = x * 1.52 + 2.35,
        v = y * 1.88 + 2.52;
      p.fillStyle = paper ? "#fdfbf4" : "#cfe6f7";
      p.fillText(m, u - 0.44, v + 0.83, 1.79);
      p.fillStyle = paper ? "#535c6b" : "#07111b";
      p.fillText(m, u, v, 1.82);
      p.fillText(m, u + 0.14, v + 0.17, 1.82);
    }
  const footprints = [];
  for (let j = 0, y = h * 1.012; y > h * 0.584 && j < 31; j++) {
    const z = clamp((y / h - 0.522) / 0.49),
      k = pose(y);
    if (!k) break;
    const forward = pose(y - h * 0.019),
      back = pose(y + h * 0.016);
    const tilt = forward && back ? Math.atan2(forward.x - back.x, h * 0.035) : 0;
    const side = j % 2 ? 1 : -1;
    const len =
      clamp((k.b - 3) / 39) *
      max(4, min(tall ? w * 0.046 : h * 0.033, k.b * 0.23)) *
      (0.68 + 0.345 * z);
    const x = k.x + k.b * (side * 0.119 + 0.044 * sin(j * 0.91) + 0.029 * seed());
    if (len > 2.65)
      footprints.push({
        x,
        y,
        len,
        tilt: tilt + 0.119 * side + (seed() - 0.5) * 0.24,
        opacity: smooth(0.017, 0.48, z) * (0.68 + 0.32 * seed()),
        start: 0.09 + 0.38 * seed(),
      });
    y -= max(5, h * (0.009 + 0.057 * z) * (0.87 + 0.25 * seed()));
  }
  return () => {
    const snow = season.snow;
    if (snow < 0.08) return;
    ctx.save();
    for (const f of footprints) {
      let strength = smooth(f.start, f.start + 0.29, snow);
      if (strength < 0.003) continue;
      const angle = f.tilt,
        v = (f.len / 20) * scale;
      ctx.globalAlpha = clamp(strength * (paper ? 0.8 : 1.28) * f.opacity);
      ctx.setTransform(
        v * cos(angle),
        v * sin(angle),
        -v * sin(angle),
        v * cos(angle),
        scale * f.x,
        scale * f.y,
      );
      boot.draw(ctx, -8, -11);
    }
    ctx.restore();
  };
}
// Short flights between the nearest flowers. The dark edge and pale tips
// are separate runs of type, with the two wings foreshortened on each beat.
function butterflies(G) {
  const { width: w, height: h, scale, tall, ctx } = G;
  const seed = rng(paper ? 3913 : 8355);
  const routes = paper
    ? [
        [0.147, 0.721, 0.089, 0.059, 3],
        [0.584, 0.667, 0.082, 0.043, 2],
        [0.885, 0.834, 0.053, 0.041, 4],
      ]
    : [
        [0.197, 0.743, 0.124, 0.092, 2],
        [0.672, 0.797, 0.092, 0.057, 3],
      ];
  const flock = routes.slice(0, tall ? 2 : 3).map(([x, y, dx, dy, rate], i) => {
    const left = layer(12, 14, 2.4),
      p = left.pen;
    const wing = [".===. ", "\\%#*%,", " >MW@|", " /###|", " +=%/ "];
    p.font = "bold 3.25px Consolas, monospace";
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < wing[j].length; k++) {
        let c = wing[j][k];
        if (c === " ") continue;
        const ink =
          c === "@" || c === "*" || c === "."
            ? "#fff5b2"
            : c === "%" || c === "W" || c === "M"
              ? i === 1
                ? "#8ebad7"
                : "#ffc156"
              : paper
                ? "#393330"
                : "#cf663c";
        p.fillStyle = ink;
        p.fillText(c, 1.17 + k * 1.77, j * 2.21 + 2.1, 2.1);
      }
    return {
      x,
      y,
      dx,
      dy,
      rate,
      phase: TAU * seed(),
      speed: 13 + floor(9 * seed()),
      left,
      size: max(0.34, min(0.83, h / 933, w / 591)) * (tall ? 0.98 : 0.89),
    };
  });
  return (a) => {
    const visible = season.daylight * (0.34 * season.spring + 0.81 * season.summer);
    if (visible < 0.005) return;
    ctx.save();
    for (const f of flock) {
      const t = a * f.rate + f.phase,
        b = sin(f.speed * a * 4 + f.phase);
      const x = (f.x + f.dx * sin(t) + 0.016 * cos(t * 2)) * w;
      const y = (f.y + f.dy * cos(t * 2 + f.phase) + 0.013 * sin(t * 4 + f.phase) + 0.0018 * b) * h;
      const fwd = cos(t),
        tilt = -0.32 + 0.41 * sin(2 * t);
      const spread = 0.27 + 0.7 * (0.5 + 0.5 * b);
      const base = scale * f.size;
      ctx.globalAlpha = clamp(visible * (0.81 + 0.19 * abs(fwd)));
      for (let side of [-1, 1]) {
        const k = side * base * spread;
        ctx.setTransform(
          cos(tilt) * k,
          sin(tilt) * k,
          -sin(tilt) * base,
          cos(tilt) * base,
          x * scale,
          y * scale,
        );
        f.left.draw(ctx, -10.65, -7);
      }
    }
    ctx.restore();
  };
}

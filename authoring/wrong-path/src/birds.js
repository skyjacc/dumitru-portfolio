// Wings bend around a fixed body. Coordinates are in CSS pixels, avoiding
// the jump of a full text cell each time a distant bird travels one column.
function makeBirds(G) {
  const { ctx, scale, width: w, height: h, tall, short } = G;
  const seed = rng(lake ? 812 : paper ? 227 : 5241);
  const flock = Array.from({ length: lake ? 5 : 7 }, (_, i) => ({
    dx: [0, -0.96, -1.69, -2.14, -3.18, -4.58, -5.22][i],
    dy: [0, -0.36, 0.27, -0.55, 0.56, -0.68, 0.46][i] + (seed() - 0.5) * 0.51,
    beat: seed() * TAU,
    rate: 13 + floor(seed() * 4),
    size: 0.54 + 0.62 * seed(),
    weight: 0.62 + 0.37 * seed(),
  }));
  const step = min(w * 0.066, h * 0.096);
  const span = max(3.4, min(w * 0.0135, h * 0.0128, 15));
  return (a) => {
    const t = frac(a / TAU + (lake ? 0.2 : paper ? 0.185 : 0.18));
    const lead = (lake ? 0.1 : paper ? 1.09 : 1.04) + (lake ? 0.93 : paper ? -1.12 : -1.04) * t;
    const alt = lake ? (tall ? 0.388 : 0.372) : paper ? (tall ? 0.363 : 0.348) : tall ? 0.351 : 0.342;
    const mid = (alt + 0.018 * sin(7 * t + 1.01)) * h;
    const opacity = smooth(0.008, 0.225, t) * smooth(0.964, 0.72, t) * (1 - season.snow * 0.97);
    if (opacity < 0.003) return;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = paper ? "#342f28" : lake ? "#ffdead" : "#110f0d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < flock.length; i++) {
      const q = flock[i],
        x = lead * w + q.dx * step * 0.58 * (lake ? 1 : -1) + 0.04 * step * sin(3 * a + q.beat);
      const v = q.rate * a + q.beat;
      const beat = sin(v) + 0.23 * sin(2 * v + 1.4);
      const y = mid + step * (0.66 * q.dy + 0.047 * cos(2 * a + q.beat) + 0.008 * cos(v));
      const width = span * q.size,
        unit = max(1.38, width * 0.267);
      ctx.font = "bold " + unit * 2.15 + "px Consolas, monospace";
      ctx.globalAlpha = clamp(opacity * q.weight * (lake ? 0.96 : 1.26));
      ctx.fillText("v", x, y, 1.66 * unit);
      for (let side of [-1, 1]) {
        for (let j = 1; j <= 5; j++) {
          let f = j / 5;
          const py = y - width * (0.22 * sin(f * PI) + (0.16 + 0.48 * beat) * f * f);
          const px = x + side * width * f * (1 - 0.2 * sq(beat));
          const slope = side * (0.6 * cos(f * PI) + 2 * (0.16 + 0.48 * beat) * f);
          ctx.fillText(abs(slope) < 0.22 ? "-" : slope > 0 ? "/" : "\\", px, py, unit * 1.5);
        }
      }
    }
    ctx.restore();
  };
}
function makeFireflies(G, motes) {
  const { width: w, height: h, scale, ctx } = G;
  const size = min(w * 0.016, h * 0.012, 9.5);
  return (a) => {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < motes.length; i++) {
      const [x, y, z, s, k] = motes[i];
      const amp =
        pow(0.5 + 0.5 * cos((2 + (i % 4)) * a + 21 * z), 3) *
        (season.classic
          ? 1
          : (0.26 + 0.74 * season.summer + 0.24 * season.spring) *
            (1 - season.snow) *
            (1 - season.daylight * 0.94));
      if (amp < 0.018) continue;
      const px = w * (x + 0.021 * sin(a * ((i % 3) + 1) + s * TAU)),
        py = h * (0.57 + 0.397 * y + 0.023 * cos(a * 2 + z * 11) + 0.004 * sin(6 * a + s * 6));
      if ((lake && px > w * 0.32) || (!lake && abs(px - w * 0.47) < w * 0.097)) continue;
      ctx.globalAlpha = clamp(amp * 1.14);
      ctx.font = "bold " + size * (0.72 + 0.65 * k) + "px Consolas, monospace";
      ctx.fillStyle = k > 0.53 ? "#ffd484" : "#ff9266";
      ctx.fillText(k > 0.72 ? "*" : "+", px, py);
      if (amp > 0.51) {
        ctx.fillStyle = "#ffae52";
        ctx.globalAlpha = (amp - 0.51) * 0.46;
        ctx.font = "bold " + size * 2 + "px Consolas, monospace";
        ctx.fillText(".", px, py - size * 0.54);
      }
    }
    ctx.restore();
  };
}

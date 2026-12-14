// Ripples are drawn behind the jetty and the grasses. A crest widens and
// fades over a whole number of periods and stays clear of the ice edge.
function waterRings(G) {
  const { width: w, height: h, ctx, scale, cols: C, sx, sy, tall } = G;
  const seed = rng(584041);
  const events = [
    [0.287, 0.582, 0.072, 3, 0.12],
    [0.726, 0.559, 0.034, 4, 0.72],
    [0.183, 0.811, 0.054, 3, 0.48],
    [0.888, 0.645, 0.056, 3, 0.92],
    [0.375, 0.724, 0.045, 2, 0.56],
    [0.587, 0.603, 0.049, 4, 0.95],
    [0.073, 0.711, 0.086, 2, 0.155],
  ];
  const ripples = [];
  for (const [u, v, width, rate, phase] of events) {
    const x = u * w,
      y = (v + (tall ? 0.038 : 0)) * h;
    const at = floor(x / sx) + floor(y / sy) * C;
    if (G.material[at] !== 5) continue;
    const r = width * min(w, h * 1.7);
    const ratio = tall ? 0.267 : 0.163;
    const stamp = layer(r * 2.35, r * ratio * 3.1, min(3, scale * 1.54));
    const p = stamp.pen;
    const pitch = max(1.34, min(3, r * 0.057));
    p.font = "bold " + pitch * 1.8 + "px Consolas, monospace";
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 115; k++) {
        const a = (TAU * k) / 115 + 0.13 * j;
        if (seed() > 0.69 || abs(sin(a)) < 0.122) continue;
        const px = r * (1.175 + cos(a) * (1 - 0.236 * j)),
          py = r * ratio * (1.55 + sin(a) * (1 - 0.249 * j));
        p.fillStyle = seed() > 0.26 ? "#c3d6e5" : "#f9d991";
        p.globalAlpha = (0.49 + 0.51 * seed()) * (j ? 0.72 : 1);
        p.fillText(k % 13 === 0 ? "~" : k % 7 === 0 ? "." : "-", px, py, pitch * 1.57);
      }
    ripples.push({ x, y, r, rate, phase, stamp, ratio, at });
  }
  return (a) => {
    const warmth =
      (1 - smooth(0.007, 0.125, season.ice)) *
      (0.94 * season.summer + 0.51 * season.spring + 0.37 * season.autumn + 0.24 * season.early);
    if (warmth < 0.005 || season.classic) return;
    ctx.save();
    for (const r of ripples) {
      const t = frac((r.rate * a) / TAU + r.phase);
      if (t > 0.68 || G.ice.cover[r.at] > 0.01) continue;
      const open = t / 0.68;
      const spread = (0.1 + 0.9 * (1 - sq(1 - open))) * scale;
      ctx.globalAlpha = clamp(smooth(0, 0.14, open) * smooth(0.97, 0.09, open) * warmth);
      ctx.setTransform(spread, 0, 0, spread, r.x * scale, r.y * scale);
      r.stamp.draw(ctx, -r.r * 1.175, -r.r * 1.55 * r.ratio);
    }
    ctx.restore();
  };
}

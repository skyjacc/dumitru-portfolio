// A second, finer pitch is reserved for foreground needle clusters and stems.
// These pieces are cached separately from the animated grid of the atmosphere.
function layer(width, height, density) {
  const img = surface(ceil(width * density), ceil(height * density));
  const pen = img.getContext("2d");
  pen.scale(density, density);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const draw = (ctx, x = 0, y = 0) =>
    ctx.drawImage(img, x, y, img.width / density, img.height / density);
  return { img, pen, draw };
}
function drawPine(g, seed, x, y, height, strength, facing, spread = 0.185, rime) {
  const radius = height * spread,
    tilt = (seed() - 0.46) * radius * 0.67;
  const grain = max(1.3, min(3.45, height / 46));
  const dark = paper ? "#282923" : lake ? "#080a0b" : "#0a0c0a";
  const light = paper ? "#635d4c" : lake ? "#807d66" : "#b09a69";
  const olive = paper ? "#393a30" : lake ? "#1a2325" : "#25291f";
  const tip = paper ? "#28261f" : "#e9c288";
  g.save();
  g.translate(x, y);
  g.font = "bold " + grain * 1.98 + "px Consolas, monospace";
  function nib(x, y, mark, c, op) {
    g.fillStyle = c;
    g.globalAlpha = clamp(strength * op);
    g.fillText(mark, x, y, grain * 1.84);
  }
  const trunk = (p) => tilt * (1 - p) * (1 - 0.2 * sin(7 * p));
  for (let d = -height; d < 1; d += grain * 0.84) {
    const u = (d + height) / height;
    const reach = height * (0.003 + 0.012 * u);
    for (let z = -reach; z < reach; z += grain * 0.7) {
      nib(trunk(u) + z, d, seed() > 0.55 ? "|" : "!", dark, 0.97);
      if (z < -reach * 0.83) nib(trunk(u) + z, d, ":", light, 0.51);
    }
  }
  const count = max(7, round((height / grain) * 0.48));
  for (let i = count - 1; i >= 0; i--) {
    const u = ((i + 0.52) / count) * 0.88;
    const base = (u - 1) * height;
    for (let side of [-1, 1]) {
      const len =
        radius *
        (0.037 + 1.09 * pow(u, 0.8)) *
        (0.62 + 0.54 * seed()) *
        (0.62 + 0.41 * frac(i * 0.6111 + 0.34));
      const y0 = base + (seed() - 0.5) * grain * 3;
      const fall = (0.18 + 0.45 * seed()) * len;
      const lift = (0.12 + 0.2 * seed()) * len;
      const size = max(grain * 0.91, height * (0.014 + 0.033 * u) * (0.68 + 0.69 * seed()));
      const phase = seed() * 5;
      for (let d = 0; d < len + grain * 0.42; d += grain * 0.61) {
        const f = d / len,
          px = trunk(u) + side * d,
          py = y0 + fall * f + lift * (sin(2.77 * f) - 0.55 * f);
        if (rime && height > 26 && f > 0.22 && f < 1.04) {
          const cover = 0.49 + 0.47 * noise(x * 0.1 + px * 0.125, py * 0.37);
          const dip = grain * (0.42 + 0.4 * noise(px, py * 0.5));
          rime.globalAlpha = clamp(strength * cover * (0.45 + 0.53 * f));
          rime.fillText(
            f > 0.83 ? "-" : side > 0 ? "=" : "~",
            x + px,
            y + py - grain - dip,
            grain * 1.52,
          );
        }
        const frond = size * (1 - 0.74 * f) * (0.47 + 0.67 * seed()) + grain * 0.71;
        for (let q = -1; q < (frond / grain) * 1.27; q++) {
          let wx = (q + 0.75) * grain;
          let amt = seed(),
            dx = px + side * (wx * 0.26 + 0.44 * grain * (seed() - 0.5)),
            dy = py + wx + 0.29 * grain * sin(phase + d);
          let color = q < 0 && seed() > 0.53 && side === facing ? light : amt > 0.8 ? olive : dark;
          let alpha = color === light ? 0.33 + 0.37 * amt : 0.7 + 0.29 * amt;
          nib(
            dx,
            dy,
            amt < 0.22
              ? "v"
              : amt < 0.52
                ? "Y"
                : amt < 0.79
                  ? side < 0
                    ? "/"
                    : "\\"
                  : amt < 0.89
                    ? "T"
                    : "W",
            color,
            alpha,
          );
        }
        if (seed() > 0.67)
          nib(
            px + side * grain,
            py - grain * 0.51,
            side > 0 ? "/" : "\\",
            !paper && side === facing && seed() > 0.77 ? tip : olive,
            0.83,
          );
      }
    }
  }
  g.restore();
}
function pineLayer(G, plan, offset) {
  const { ctx, width: w, height: h, scale } = G;
  const top = max(0, min(...plan.map(([x, y, ht]) => y - ht)) - 0.028) * h;
  const end = min(1, max(...plan.map((v) => v[1])) + 0.018) * h;
  const area = layer(w, end - top, min(3, scale * 1.45));
  const seed = rng(offset);
  G.upperEdge((rime) => {
    rime.translate(0, top);
    for (const [x, y, ht, light, side, spread] of plan) {
      rime.font = "bold " + max(1.3, min(3.45, (ht * h) / 46)) * 2.45 + "px Consolas, monospace";
      drawPine(area.pen, seed, x * w, y * h - top, ht * h, light, side, spread, rime);
    }
  });
  G.fix((target) => {
    target.save();
    target.scale(scale, scale);
    area.draw(target, 0, top);
    target.restore();
  });
}
// Sub-cell strokes on a curved stem or a handrail keep lines continuous.
function thread(ctx, x, y, x1, y1, sag, width, color, opacity, mode = 0) {
  const steps = ceil(max(1, Math.hypot(x1 - x, y1 - y) + 1.4 * abs(sag)) / (width * 0.76));
  ctx.fillStyle = color;
  ctx.globalAlpha = clamp(opacity);
  ctx.font = "bold " + width * 2.08 + "px Consolas, monospace";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      dx = x1 - x,
      dy = y1 - y + 4 * sag * (1 - 2 * t);
    const px = x + dx * t,
      py = mix(y, y1, t) + sag * 4 * t * (1 - t);
    let stroke =
      abs(dy) < abs(dx) * 0.42 ? "-" : abs(dx) < abs(dy) * 0.38 ? "|" : dx * dy < 0 ? "/" : "\\";
    if (mode === 1 && i % 3 === 0) stroke = ":";
    ctx.fillText(stroke, px, py, width * 1.34);
  }
}
// Preprint blades in shallow patches. Each stalk leans farther near the
// top, keeping the roots planted as the ripple of wind passes across them.
function grassTuft(seed, ratio, size, shade, lean, reed = false) {
  const r = ratio;
  const grid = layer(size * 1.38, size * 1.14, r);
  const g = grid.pen;
  const x0 = size * 0.71,
    y0 = size * 1.1;
  const pitch = max(0.92, min(2.54, size * 0.039));
  const gold = paper ? "#5c4d34" : "#d6ae6e",
    olive = paper ? "#3c402e" : lake ? "#6c6850" : "#9a8051";
  const dark = paper ? "#272f21" : lake ? "#0c1010" : "#121916";
  const n = reed ? 9 : 15;
  const blade = max(0.78, pitch * 0.68);
  g.font = "bold " + pitch * 2 + "px Consolas, monospace";
  for (let j = 0; j < n; j++) {
    const h = size * (0.33 + 0.65 * seed()),
      xb = x0 + (seed() - 0.5) * size * 0.35;
    let curve = (seed() - 0.5) * 0.81 + lean;
    const dir = curve < 0 ? -1 : 1,
      phase = seed() * 5;
    let c = seed() > 0.74 ? gold : seed() > 0.36 ? olive : dark;
    g.fillStyle = c;
    const moment = seed();
    for (let dy = 0; dy < h; dy += blade * 0.96) {
      const t = dy / h,
        dx = t * t * h * curve + 0.037 * h * t * sin(phase + 2.39 * t);
      const v = abs(t * curve);
      g.globalAlpha = clamp(
        (c === dark ? 0.94 : 0.58) * (0.42 + 0.72 * moment) * smooth(-0.02, 0.52, t) * shade,
      );
      let ch = v < 0.085 ? "|" : v < 0.18 ? "!" : dir < 0 ? "\\" : "/";
      g.fillText(ch, xb + dx, y0 - dy, pitch * 1.3);
      if (t < 0.68 && moment > 0.48)
        g.fillText("|", xb + dx + dir * pitch * 0.61, y0 - dy, pitch * 1.3);
    }
    if (h > size * 0.69 && seed() > 0.49) {
      const x = xb + curve * h + 0.037 * h * sin(phase + 2.39),
        y = y0 - h;
      g.fillStyle = reed ? (moment > 0.53 ? dark : "#7a502e") : gold;
      for (let b = 0; b < (reed ? 6 : 4); b++) {
        g.globalAlpha = clamp((reed ? 0.97 : 0.74) * shade);
        g.fillText(
          reed ? "W" : b % 2 ? "!" : "*",
          x + b * pitch * curve * 1.27,
          y - b * pitch,
          pitch * 1.57,
        );
      }
    }
  }
  return { img: grid.img, x: x0, y: y0, size, r };
}
function breeze(G, plants, salt, reed = false) {
  const seed = rng(salt),
    ratio = min(2.75, G.scale * 1.52);
  const bank = Array.from({ length: 15 }, () =>
    grassTuft(seed, ratio, reed ? 94 : 60, 0.77 + seed() * 0.23, 0.32 * (seed() - 0.52), reed),
  );
  const sorted = plants.slice().sort((a, b) => a[1] - b[1]);
  const start =
    floor(max(0, min(G.height, ...sorted.map((p) => p[1] - p[2] * 1.18))) * G.scale) / G.scale;
  const bed = layer(G.width, max(1, G.height - start), G.scale);
  const g = bed.pen;
  const motion = [];
  const limit = G.tall || G.short ? 12 : 37;
  for (const [x, y, len, alpha] of sorted) {
    const tuft = bank[floor(seed() * bank.length)];
    const tilt = seed() * 0.25 - 0.072,
      phi = (x / G.width) * 11 + seed() * 0.82,
      offset = seed() * 2.2;
    let s = len / tuft.size;
    if (len > G.height * (reed ? 0.055 : 0.035) && seed() > (G.tall ? 0.88 : 0.81)) {
      motion.push({ x, y, alpha, tuft, tilt, phi, offset, s, order: seed() });
      continue;
    }
    g.setTransform(
      G.scale * s,
      0,
      -G.scale * s * tilt,
      G.scale * s,
      x * G.scale,
      (y - start) * G.scale,
    );
    g.globalAlpha = alpha * 0.81;
    g.drawImage(tuft.img, -tuft.x, -tuft.y, tuft.img.width / tuft.r, tuft.img.height / tuft.r);
  }
  motion.sort((a, b) => a.order - b.order);
  motion.length = min(motion.length, limit);
  G.fix((target) => target.drawImage(bed.img, 0, round(start * G.scale)));
  return (a) => {
    const g = G.ctx;
    g.save();
    g.scale(G.scale, G.scale);

    for (const p of motion) {
      const { x, y, alpha, tuft, tilt, phi, offset, s } = p;
      const amp = (reed ? 0.057 : 0.124) * (sin(3 * a + phi) + 0.45 * sin(5 * a + phi * 2 + offset));
      g.setTransform(
        G.scale * s,
        0,
        -G.scale * s * (amp + tilt),
        G.scale * s,
        x * G.scale,
        y * G.scale,
      );
      g.globalAlpha = alpha * (1 - 0.49 * season.snow);
      g.drawImage(tuft.img, -tuft.x, -tuft.y, tuft.img.width / tuft.r, tuft.img.height / tuft.r);
    }
    g.restore();
  };
}

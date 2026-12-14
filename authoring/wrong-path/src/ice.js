// A separate material lives beneath the pier. Distance from a sheltered
// bank, depth, contact with a timber pile and local currents determine when
// the water freezes. The entire field is stationary and reversibly scrubbed.
function makeIce(G, L, walk) {
  const { width: w, height: h, rows: R, cols: C, scale, material, cw, ch, W, H } = G;
  const { horizon, hY, hash } = L;
  const H0 = h - hY,
    n = R * C,
    first = horizon * C;
  const order = new Float32Array(n),
    shadow = new Float32Array(n);
  const faces = new Float32Array(n),
    gx = new Float32Array(n),
    gy = new Float32Array(n);
  const grit = new Float32Array(n);
  const plate = new Uint32Array(n),
    cover = new Float32Array(n),
    rim = new Float32Array(n);
  const { rails } = walk,
    feet = rails.flat().filter((p) => p.z <= 1);
  const rand = rng(618733);
  const y0 = horizon * ch;
  const start = y0 * W;
  const surfaceSize = H - y0;
  const paint = surface(W, surfaceSize),
    ctx = paint.getContext("2d", { willReadFrequently: true });
  const marked = new Uint8Array(n);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const small = max(0.94, min(1.81, min(h / 505, w / 705)));
  // Thin crevices use two offset runs of type: a dark face and a blue lip.
  // Jagged changes and sharply angled offshoots occur at different scales.
  function strand(x1, y1, x2, y2, size, strength) {
    const length = Math.hypot(x2 - x1, y2 - y1),
      count = max(1, ceil(length / (size * 0.59)));
    const slope = (y2 - y1) / (x2 - x1 + 0.00001);
    const mark = abs(slope) < 0.22 ? "-" : abs(slope) > 1.38 ? "|" : slope > 0 ? "\\" : "/";
    ctx.font = "bold " + round(size * 2.38 * 4) * 0.25 + "px Consolas, monospace";
    for (let i = 0; i < count; i++) {
      const k = i / count,
        dx = mix(x1, x2, k),
        dy = mix(y1, y2, k);
      const v = rand(),
        type = v > 0.967 ? "+" : v < 0.043 ? "." : mark;
      ctx.globalAlpha = strength * (0.74 + 0.26 * v);
      ctx.fillStyle = "#061522";
      ctx.fillText(type, dx + size * 0.66, dy + size * 0.95, size * 1.77);
      ctx.fillStyle = v > 0.73 ? "#daeafb" : "#98c9ef";
      ctx.globalAlpha = strength * (0.51 + 0.47 * v);
      ctx.fillText(type, dx, dy, size * 1.75);
    }
  }
  function crack(x, y, length, heading, depth, weight, compress) {
    let angle = heading,
      remaining = length;
    const hops = 5 + floor(rand() * 5);
    for (let j = 0; j < hops && remaining > 0; j++) {
      const ds = min(remaining, (length * (0.53 + 1.24 * rand())) / hops);
      angle = mix(angle, heading, 0.3) + (rand() - 0.5) * 0.995;
      const bx = x + cos(angle) * ds,
        by = y + compress * sin(angle) * ds;
      const midx = mix(x, bx, 0.48) + ds * (rand() - 0.5) * 0.19;
      const midy = mix(y, by, 0.55) + ds * (rand() - 0.5) * 0.115;
      const energy = weight * (0.25 + (0.75 * remaining) / length);
      const k = max(0.79, small * (0.41 + 0.48 * energy) * (1 + depth * 0.22));
      strand(x, y, midx, midy, k, energy);
      strand(midx, midy, bx, by, k, energy * 0.92);
      if (depth > 0 && j > 0 && rand() > 0.69)
        crack(
          bx,
          by,
          ds * (1.16 + 1.74 * rand()),
          angle + (rand() > 0.5 ? 1 : -1) * (0.49 + 0.84 * rand()),
          depth - 1,
          energy * 0.81,
          compress,
        );
      x = bx;
      y = by;
      remaining -= ds;
      if (x < -0.03 * w || x > w * 1.03 || y < 0 || y > H0) break;
    }
  }
  const fractureSites = [
    [0.014, 0.578, 0.276, -0.27, 2, 0.91],
    [0.233, 0.476, 0.196, 0.83, 2, 0.87],
    [0.185, 0.978, 0.255, -1.06, 2, 0.82],
    [0.825, 0.808, 0.225, -0.577, 2, 0.83],
    [0.782, 0.354, 0.268, 0.127, 2, 0.78],
    [0.514, 0.193, 0.18, 2.77, 1, 0.64],
    [0.316, 0.257, 0.16, 0.28, 2, 0.61],
    [0.302, 0.74, 0.142, -0.72, 2, 0.82],
  ];
  for (const [x, z, len, angle, depth, light] of fractureSites) {
    const stretch = G.tall ? 0.95 : 0.55;
    crack(x * w, z * H0, len * min(w, H0 * 4.2), angle, depth, light, stretch);
  }
  // Frozen air bubbles form loose vertical clusters, mostly in the foreground.
  for (let i = 0; i < (G.tall ? 41 : 93); i++) {
    const u = rand(),
      z = 0.06 + 0.98 * rand(),
      x = u * w,
      y = z * H0;
    const size = small * (0.59 + z * 1.14);
    for (let k = 0; k < 2 + floor(rand() * 6); k++) {
      const dx = (rand() - 0.5) * size * 16,
        dy = (rand() - 0.5) * size * 8;
      ctx.globalAlpha = 0.22 + 0.58 * rand();
      ctx.font = "bold " + size * (1.4 + rand() * 1.9) + "px Consolas, monospace";
      ctx.fillStyle = rand() > 0.5 ? "#adcde0" : "#e5f6fd";
      ctx.fillText(rand() > 0.74 ? "o" : ".", x + dx, y + dy, size * 2.1);
    }
  }
  for (const p of feet) {
    const y = p.y - hY + max(2, p.half * 0.93),
      width = p.half * 2.43 + 2;
    for (let i = 0; i < 2; i++) {
      const r = width * (1 + i * 0.36);
      let last = null;
      for (let j = 0; j <= 32; j++) {
        const a = (TAU * j) / 32;
        const px = p.x + r * cos(a) * (0.92 + 0.17 * rand()),
          py = y + r * sin(a) * 0.292 + small * rand();
        if (last && rand() > 0.28 + i * 0.23)
          strand(last[0], last[1], px, py, small * 0.87, 0.77 - 0.32 * i);
        last = [px, py];
      }
    }
    if (p.z > 0.055)
      crack(
        p.x + p.side * width,
        y + 0.84 * small,
        width * (1.6 + rand() * 1.6),
        p.side > 0 ? 0.11 : 2.86,
        1,
        0.87,
        0.49,
      );
  }
  // Keep only the occupied tiles of this high-resolution etching.
  const trace = ctx.getImageData(0, 0, W, surfaceSize).data;
  for (let j = 3; j < trace.length; j += 4) {
    if (!trace[j]) continue;
    const p = j >> 2;
    marked[first + floor(p / W / ch) * C + floor((p % W) / cw)] = 1;
  }
  paint.width = 1;
  const lakeCells = [];
  for (let y = horizon; y < R; y++)
    for (let x = 0; x < C; x++) {
      const i = y * C + x;
      if (material[i] !== 5) continue;
      const u = (x + 0.5) / C,
        z = (y - horizon + 0.5) / (R - horizon);
      const bank = abs(2 * u - 1),
        near = 1 - smooth(0.043, 0.37, z);
      const coves = fbm(u * 6.7 + 1.3 * z, 11 * z + 5),
        shelf = fbm(u * 21 + 0.6 * z, 54 * z);
      const stream = bell(
        (u - 0.505 + 0.046 * sin(z * 9 + 0.48) + 0.09 * (coves - 0.5)) / (0.072 + 0.034 * z),
      );
      const wind = fbm(u * 4 + z * 0.513, z * 63 + sin(11 * u + z) * 1.3);
      const scratch = noise(173 * u, 492 * z),
        bubble = hash[i];
      let post = 0,
        cast = 0;
      for (const p of feet) {
        const dx = (u * w - p.x) / (p.half * 3.48 + 4),
          dy = (z * H0 + hY - p.y - p.half * 0.9) / (p.half * 1.48 + 3);
        if (abs(dx) > 4 || abs(dy) > 12) continue;
        post = max(post, bell(dx) * bell(dy));
        if (dy > 0) cast = max(cast, bell((dx - 0.02 * dy) * 2.32) * bell(dy * 0.235));
      }
      const main = 0.62 - 0.46 * pow(bank, 1.33) - 0.32 * near + 0.164 * stream - 0.51 * post;
      // Irregular plates separate along hairline cracks during thaw. Perspective
      // compresses both the size of the polygons and the gaps at the far bank.
      const fx = u * (G.tall ? 6.1 : 11.5) + 0.72 * (shelf - 0.5);
      const fy = 8.2 * sqrt(z + 0.18) + 0.16 * (wind - 0.53);
      let nearest = 100,
        next = 100;
      for (let r = -1; r <= 1; r++)
        for (let q = -1; q <= 1; q++) {
          const col = floor(fx) + q,
            row = floor(fy) + r;
          const rx = col + 0.19 + 0.61 * table[(191 * col + 741 * row) & 65535] - fx;
          const ry = row + 0.08 + 0.83 * table[(71 * col + 219 * row + 16854) & 65535] - fy;
          const dist = rx * rx + ry * ry;
          if (dist < nearest) {
            next = nearest;
            nearest = dist;
          } else if (dist < next) next = dist;
        }
      faces[i] = 1 - smooth(0.008, 0.123, sqrt(next) - sqrt(nearest));
      grit[i] = 0.46 * wind + 0.27 * scratch + 0.27 * bubble;
      order[i] = max(
        0.046,
        min(0.924, main + 0.39 * (coves - 0.48) + 0.13 * (shelf - 0.46) + 0.054 * (wind - 0.53)),
      );
      // A winding, warmer channel re-opens before the plates break up.
      shadow[i] = clamp(0.65 * stream + 0.28 * (1 - bank) + 0.38 * post - 0.35 * (coves - 0.52));
      const lit = bell((u - 0.498) / (0.071 + 0.119 * z));
      const reflection =
        lit * (0.2 + 0.48 * bell((z - 0.232) / 0.322)) * (0.32 + 0.54 * wind + 0.11 * bubble);
      const seam = sin(u * 19 + z * 46 + 6 * (coves - 0.5) + 1.2 * scratch);
      const scuff = pow(max(0, seam), 9) * (0.27 + 0.5 * scratch);
      let value =
        0.108 + 0.238 * wind + 0.127 * scratch + 0.107 * shelf + 0.106 * bubble + 0.117 * scuff;
      value *= 0.74 + 0.52 * coves - 0.21 * bank - 0.19 * z;
      value += 1.18 * reflection - 0.115 * cast + 0.079 * post;
      value += 0.105 * (1 - bank * 0.33) * (0.71 + 0.5 * scratch);
      value += faces[i] * (0.07 * scratch - 0.021);
      value *= 0.64 + 0.36 * smooth(0, 0.068, z);
      const color =
        lit > 0.68 && wind > 0.46
          ? 3
          : lit > 0.59
            ? 13
            : wind > 0.66 || scuff > 0.49
              ? 0
              : shelf > 0.46
                ? 14
                : 9;
      const mark =
        wind > 0.712
          ? "="
          : scuff > 0.54
            ? "/"
            : scratch > 0.892
              ? "+"
              : scratch > 0.736
                ? "~"
                : bubble > 0.616
                  ? "-"
                  : bubble > 0.4
                    ? "_"
                    : bubble > 0.15
                      ? "."
                      : ":";
      plate[i] = tile(color, value, idx(mark));
      lakeCells.push(i);
    }
  const areas = Uint32Array.from(lakeCells);
  // Threshold slopes within each text cell give the ice a tapered edge.
  const clampSlope = (x) => max(-0.067, min(0.067, x));
  for (const i of areas) {
    const at = (k) => (material[k] === 5 ? order[k] : order[i]);
    gx[i] = clampSlope((at(i - 1) - at(i + 1)) * 0.5);
    gy[i] = clampSlope((at(i - C) - at(i + C)) * 0.5);
  }
  // Only a calendar edit updates the field. Frozen cells skip the wave solver.
  let coverage = 0;
  function refresh(s) {
    if (s.ice <= 0.0001) {
      cover.fill(0);
      rim.fill(0);
      coverage = 0;
      return;
    }
    let total = 0;
    for (let j = 0; j < areas.length; j++) {
      const i = areas[j],
        bound = order[i] + s.thaw * (0.138 * shadow[i] + 0.184 * faces[i]);
      const distance = s.ice - bound;
      const amount = smooth(-0.062, 0.056, distance) * smooth(0.0, 0.088, s.ice);
      cover[i] = amount;
      total += amount;
      rim[i] = distance;
    }
    coverage = total / areas.length;
  }
  const cached = new Uint32Array(cw * ch);
  function imprint(i, stamp, solid, offset) {
    const edge = rim[i],
      fissure = cover[i] * (0.86 + 0.14 * season.thaw);
    const markedCell = marked[i],
      fine = grit[i],
      fade = smooth(0, 0.114, season.ice);
    const surface = cover[i];
    if (surface >= 0.9999 && !markedCell) return solid;
    const rough = surface > 0.001 && surface < 0.9999;
    let current = offset - start;
    for (let y = 0, k = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++, k++) {
        const code = solid[k],
          water = stamp[k];
        let a = surface,
          border = 0;
        if (rough) {
          const ripple = table[((current + x) * 59) & 65535] - 0.5;
          const depth =
            edge + gx[i] * ((x + 0.5) / cw - 0.5) + gy[i] * ((y + 0.5) / ch - 0.5) + 0.012 * ripple;
          a = mix(
            a,
            smooth(-0.029, 0.025, depth) * fade,
            0.75 * smooth(0.0, 0.088, surface) * smooth(1, 0.92, surface),
          );
          border = (1 - smooth(0.001, 0.013, abs(depth - 0.003))) * (0.059 + 0.34 * fine) * fade;
          border *= smooth(0.001, 0.094, surface) * smooth(1, 0.942, surface);
        }
        let r = mix(water & 255, code & 255, a),
          g = mix((water >> 8) & 255, (code >> 8) & 255, a),
          b = mix((water >> 16) & 255, (code >> 16) & 255, a);
        if (border > 0.002) {
          r = mix(r, 178, border);
          g = mix(g, 219, border);
          b = mix(b, 242, border);
        }
        if (markedCell) {
          const p = (current + x) * 4,
            t = (trace[p + 3] / 255) * fissure;
          if (t > 0.001) {
            r = mix(r, trace[p], t);
            g = mix(g, trace[p + 1], t);
            b = mix(b, trace[p + 2], t);
          }
        }
        cached[k] = 0xff000000 | (round(b) << 16) | (round(g) << 8) | round(r);
      }
      current += W;
    }
    return cached;
  }
  return {
    cover,
    plate,
    refresh,
    imprint,
    get coverage() {
      return coverage;
    },
  };
}

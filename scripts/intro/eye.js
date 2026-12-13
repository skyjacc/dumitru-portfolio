/* A type engraving. Use a single deterministic grid for skin, the curved
   eyeball, its moving pupil and the light reflected on the cornea. */
function createAsciiEye(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const { min, max, abs, sin, cos, sqrt, floor, round } = Math;
  const distance = (x, y) => sqrt(x * x + y * y);
  const unit = (t) => min(1, max(0, t));
  const smooth = (t) => {
    t = unit(t);
    return t * t * (3 - 2 * t);
  };
  const band = (value, width) => unit(1 - abs(value) / width);
  const paper = '#080808';
  // Several glyphs per weight keep the rows legible without a single repeating symbol.
  const glyphs = [
    '    ',
    " .,'",
    ':;.-',
    '/+;:',
    'i~!l',
    'rxv+',
    '*=co',
    'xwuo',
    'YoOa',
    'KsdZ',
    'N8XH',
    'W#%B',
    'M@$#',
  ].join('');
  const ivory = [
    '#211c1c',
    '#423637',
    '#776664',
    '#a49a95',
    '#c5b9b4',
    '#d8c6c2',
    '#ead5d5',
    '#ffefec',
    '#fffdfa',
  ];
  const carmine = [
    '#230e0e',
    '#552127',
    '#783036',
    '#9d4041',
    '#b34446',
    '#cd5252',
    '#e36261',
    '#ed8183',
    '#ffc7c8',
  ];
  const inks = [...ivory, ...carmine, '#40b3ac', '#e53836', '#135758', '#a51a25'];
  const paletteLength = ivory.length;
  const density = (amount) => min(12, floor(amount * 11.7 + 1.54));
  const inkScale = 8.4;

  // Use one stamp for each (weight, ink) pair. Only changed cells are repainted.
  let cw, ch, columns, rows, cells, grid, buffer, pixels, stamps, source;
  let needsCommit = false;
  function* typeset(width, height) {
    columns = min(204, max(121, round(width / 6.05)));
    cw = max(6, round(min(width * Math.max(1.6, Math.min(devicePixelRatio || 1, 2)), 1960) / columns));
    ch = round(cw * 1.38);
    rows = round(((height / width) * columns * cw) / ch);
    const atlas = document.createElement('canvas');
    atlas.width = cw * glyphs.length;
    atlas.height = ch * inks.length;
    const brush = atlas.getContext('2d', { willReadFrequently: true });
    brush.fillStyle = paper;
    brush.fillRect(0, 0, atlas.width, atlas.height);
    brush.font = 'bold ' + round(cw * 1.67) + 'px Consolas, "Liberation Mono", monospace';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    for (const [row, ink] of inks.entries()) {
      const weight = row % paletteLength;
      // The density and ink ramps share one input. Only draw matching
      // glyphs and their neighbours, including any bleed from adjacent rows.
      // Ramp boundaries and colour fringes can use the full alphabet.
      const narrow = row < paletteLength * 2 && weight > 0 && weight < paletteLength - 1;
      const start = narrow ? max(4, 4 * density((weight - 1) / inkScale) - 1) : 4;
      const end = narrow ? min(glyphs.length, 4 * density((weight + 2) / inkScale) + 5) : glyphs.length;
      brush.fillStyle = ink;
      if (row < paletteLength * 2 && weight >= 3) {
        brush.globalAlpha = row < paletteLength ? 0.28 : 0.41;
        for (let i = start; i < end; i++) {
          const x = (i + 0.5) * cw,
            y = (row + 0.535) * ch;
          brush.fillText(glyphs[i], x, y + ch * 0.093, cw);
          brush.fillText(glyphs[i], x, y - ch * 0.102, cw);
        }
        brush.globalAlpha = 1;
      }
      for (let i = start; i < end; i++) brush.fillText(glyphs[i], (i + 0.5) * cw, (row + 0.535) * ch, cw);
      yield;
    }
    // Flatten the atlas once. A typed copy per tile avoids thousands of
    // individual draw calls when the lids sweep across the whole field.
    source = new Uint32Array(brush.getImageData(0, 0, atlas.width, atlas.height).data.buffer);
    stamps = [];
    buffer = ctx.createImageData(columns * cw, rows * ch);
    pixels = new Uint32Array(buffer.data.buffer);
    pixels.fill(source[0]);
  }
  function mark(shade, red, grain) {
    if (shade < 0.052) return 0;
    const amount = unit(shade + (grain - 0.5) * 0.069);
    const ink = (red ? paletteLength : 0) + min(8, floor(amount * inkScale));
    return ink * glyphs.length + density(amount) * 4 + floor(grain * 4);
  }
  function glyphRows(code) {
    const x = (code % glyphs.length) * cw;
    const y = floor(code / glyphs.length) * ch;
    const slices = [];
    for (let j = 0; j < ch; j++) {
      const start = (y + j) * glyphs.length * cw + x;
      slices.push(source.subarray(start, start + cw));
    }
    stamps[code] = slices;
    return slices;
  }
  function stamp(code, x, y) {
    const glyph = stamps[code] || glyphRows(code),
      width = buffer.width;
    let offset = y * width + x;
    for (let i = 0; i < ch; i++, offset += width) pixels.set(glyph[i], offset);
  }

  // The central 464 units are the main engraving, with additional edge bleed. The almond tilts down
  // toward the outer canthus. Upper and lower lids have different curvatures.
  function* etch(width, height) {
    cells = [];
    grid = new Uint16Array(rows * columns);
    const step = (height / width > 0.65 ? 476 : 516) / columns;
    let seed = 217;
    function noise() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const halfHeight = (rows * 0.5 * step * ch) / cw;
    for (let i = 0; i < columns; i++) {
      const x = (i + 0.5 - columns / 2) * step;
      const a = abs(x / 210);
      const arch = Math.pow(max(0, 1 - a * a), 0.768);
      const seam = x * 0.189 + 2.9 * sin(x * 0.023);
      const top = seam - (83 - 3.1 * cos(x * 0.022) - 6.5 * sin(x * 0.021)) * arch;
      const bottom = seam + (79 + 3.5 * cos(x * 0.02) + 2.4 * sin(x * 0.021)) * arch;
      const side = unit((1.228 - a) / 0.37);
      for (let j = 0; j < rows; j++) {
        const y = ((j + 0.5 - rows / 2) * step * ch) / cw;
        const grain = noise(),
          chance = noise(),
          variation = noise();
        const inside = y > top && y < bottom;
        const upper = y < seam;
        const spread = upper ? top - y : y - bottom;
        const fade = side * unit((halfHeight - abs(y)) / 39);
        if (!inside && fade === 0) continue;
        // Uneven pools of light, hatched folds and a dark wet lash line.
        const knot =
          sin(0.134 * x + 0.168 * y + sin(y * 0.19)) +
          cos(0.214 * x - 0.271 * y) +
          sin(0.351 * y - 0.019 * x);
        const ridge = spread + knot * 1.8 + sin(x * 0.07) * 2.5;
        const cheek = unit(1 - distance((x + 146) / 177, (y - 108) / 90));
        const brow = unit(1 - distance((x - 182) / 86, (y + 59) / 114));
        const edge = unit(1 - distance((x + 203) / 130, (y + 105) / 70));
        const glint = unit(1 - distance((x - 190) / 37, (y + 22) / 47));
        const reflection = unit(1 - distance((x + 155) / 91, (y - 140) / 16));
        const highlight = max(cheek * 1.48 + reflection * 0.75, glint * 1.25, brow * 0.95, edge * 0.96);
        const cut = upper ? smooth((ridge - 14) / 27) : smooth((ridge - 14) / 16);
        const wisps = band(ridge - 27, 12) + 0.48 * band(ridge - 66, 12) + 0.27 * band(ridge - 97, 9);
        const hatching = sin((x + y * 0.22) * 0.39 + sin(0.052 * y) * 2.1);
        const pool = highlight * (0.63 + chance * 0.63) + 0.34 * wisps * max(0, knot * 0.46);
        const scatter =
          variation * 0.65 +
          grain * 0.27 +
          knot * 0.11 +
          hatching * 0.19 +
          0.19 +
          sin(y * 0.57 + x * 0.032) * 0.215;
        let skin = cut * pool * smooth((scatter - 0.25) / 0.53);
        if (variation > 0.954) skin += chance * 0.42;
        if (!upper && ridge > 7 && ridge < 32)
          skin += band(ridge - 16, 11) * band(y - 93, 82) * chance * 0.68;
        if (!upper && ridge > 5) skin += band(ridge - 12, 7) * max(0, grain - 0.34);
        const wine =
          chance < 0.185 ||
          (!upper && x > 12 && chance < 0.57) ||
          sin(x * 0.039 - y * 0.081 + knot * 0.38) > 0.84;
        const etched = mark(skin * fade * (wine ? 0.6 : 1), wine, grain);
        if (!inside && !etched && (a > 1.17 || fade < 0.04)) continue;

        // A red capillary bed beneath the white, concentrated at the corners.
        const vessel =
          inside && sin(y * 0.32 + x * 0.12 + sin(x * 0.147) * 1.12 + sin(y * 0.077 + x * 0.05) * 1.6);
        const sclera = inside ? 0.968 - 0.13 * a - 0.039 * abs(knot) - 0.08 * chance : 0;
        const blood = a > 0.707 + 0.162 * variation || (a > 0.517 && vessel > 0.765 + 0.126 * chance);
        cells.push({
          x,
          y,
          i,
          j,
          id: j * columns + i,
          px: i * cw,
          py: j * ch,
          grain,
          chance,
          etched,
          // The tissue follows the crease when the upper lid passes over the iris.
          veil: inside ? mark((0.04 + 0.23 * pool + 0.039 * knot) * scatter, wine, grain) : 0,
          top,
          bottom,
          seam,
          inside,
          sclera,
          blood,
          last: 0,
        });
      }
      yield;
    }
  }

  function iris(x, y, r, grain, chance, light, pupil) {
    // A black outer ring separates the iris from the much cooler sclera.
    if (r > 0.947) return mark(0.023 + 0.056 * chance, false, grain);
    if (r < pupil) return 0;
    const a = Math.atan2(y, x);
    const t = (r - pupil) / (0.948 - pupil);
    const warp = 0.028 * sin(a * 7) + 0.019 * sin(a * 3 + 1.42) + 0.005 * sin(t * 9 + a * 11);
    const angle = a + warp;
    const lobes = cos(17 * angle + 0.35 * sin(5 * a) + 0.24 * t);
    const fine = cos(77 * angle + sin(43 * a) * 0.73 + t * 0.82);
    const thread = sin(148 * a + t * 3.1 + sin(a * 28) * 1.28);
    const end = 0.567 + 0.167 * lobes + 0.123 * fine + 0.066 * sin(8 * a) + 0.069 * thread;
    const red = t < end + 0.131 * (chance - 0.4) && lobes + 0.21 * fine > -0.57;
    const shine = 0.768 + 0.042 * cos(a - 1.6) + 0.096 * grain + 0.04 * thread;
    const detail = 0.095 * fine + 0.053 * thread + 0.07 * sin(33 * r + a * 7) * fine;
    if (red) {
      return mark((0.668 + 0.035 * lobes + 0.21 * grain + detail - 0.015 * t) * light, true, grain);
    }
    const halo = 0.85 + 0.15 * smooth(t * 3);
    return mark(
      (shine + detail * 0.58 - 0.182 * band(t - 0.44, 0.38) * unit(lobes + 0.45)) * light * halo,
      false,
      grain
    );
  }

  function globe(c, pose, cx, cy, rx, ry) {
    const shift = 0.103 * cy;
    // The upper lid traverses more of the cornea than the lower one.
    const lash = c.seam + (c.bottom - c.seam) * 0.36;
    const upper = c.y - (lash + (c.top - lash + shift) * pose.open);
    const lower = lash + (c.bottom - lash) * smooth(pose.open) - c.y;
    if (upper < 0 || lower < 0) {
      const crease = max(-upper, -lower);
      if (crease > 20) {
        const fold = band(crease - 38, 17) * band(c.x + 121, 71);
        if (fold > 0.2 && c.grain < 0.77) return mark(fold * (0.43 + c.chance * 0.49), false, c.grain);
        return c.veil;
      }
      return mark((0.04 + 0.39 * band(crease - 11, 6)) * c.grain, true, c.grain);
    }
    const x = (c.x - cx) / rx,
      y = (c.y - cy) / ry;
    const r = sqrt(x * x + y * y);
    // The soft window and the small lower pin light travel less far than
    // the pupil. Each dissolves as the cornea turns away from that light.
    const sx = c.x - (cx * 0.49 - 24),
      sy = c.y - (cy * 0.46 - 20);
    const inside = smooth((pose.pupil + 0.012 - r) / 0.045);
    if (r < pose.pupil && abs(sx) < 22 && abs(sy) < 17) {
      const spot = (sx / 10.1) ** 2 + (sy / 8.3) ** 2;
      if (spot < 2.4) {
        const shine = 0.97 - 0.93 * smooth((cx + cy * 0.46 - 7) / 47);
        return mark((1 - spot * 0.434) * (shine + c.grain * 0.09) * inside, false, c.grain);
      }
    }
    const dot = ((c.x - (cx * 0.41 + 31)) / 6.4) ** 2 + ((c.y - (cy * 0.39 + 21)) / 4.7) ** 2;
    if (r < pose.pupil && dot < 2.4) return mark((0.72 - dot * 0.29) * inside, false, c.grain);
    const light =
      (0.952 - 0.04 * c.chance) *
      (0.52 + 0.48 * smooth((upper + 4) / 31)) *
      (0.84 + 0.16 * smooth(lower / 12)) *
      (1 - 0.14 * smooth((abs(c.x) - 103) / 83));
    if (r <= 1) return iris(x, y, r, c.grain, c.chance, light, pose.pupil);
    const shadow = 1 - 0.94 * smooth((abs(c.x) - 98) / (c.x < 0 ? 85 : 103));
    const lum = c.sclera * light * shadow;
    return mark(c.blood ? lum * 0.922 : lum, c.blood, c.grain);
  }

  // Offset colour only where neighbouring letters cross an edge. Narrow
  // interrupted scanlines pass through the eye and disappear on release.
  function channelSplit(c, pose) {
    const row = sin(c.j * 43.27 + pose.phase * 5.77);
    const strength = pose.split;
    const tear = row > 0.972 ? round(strength * 5 * sin(c.j * 12.23)) : 0;
    const source = c.id + tear;
    const offset = 1 + round(strength * 0.69);
    if (c.i + tear < offset || c.i + tear >= columns - offset) return grid[c.id];
    const left = grid[source - offset],
      right = grid[source + offset],
      center = grid[source];
    const diff = (left % glyphs.length) - (right % glyphs.length);
    if (abs(diff) < 15 || c.chance > strength * 1.5) {
      // Short horizontal tears persist even over the shadows of a shut eye.
      if ((tear || (row > 0.77 && pose.open < 0.45)) && strength > 0.51 && c.chance < strength * 0.87)
        return (paletteLength * 2 + (c.chance < 0.22 ? 1 : 3)) * glyphs.length + 24 + floor(c.grain * 13);
      return center;
    }
    const cyan = diff < 0;
    const glyph = (cyan ? right : left) % glyphs.length;
    const bright = strength > 0.41 && c.grain < 0.85;
    const ink = paletteLength * 2 + (cyan ? 0 : 1) + (bright ? 0 : 2);
    return ink * glyphs.length + glyph;
  }

  function draw(pose) {
    if (!cells) return;
    const cx = pose.x * 68,
      cy = pose.y * 57;
    const rx = 125 - abs(pose.x) * 5,
      ry = 123 - abs(pose.y) * 4;
    for (const c of cells) {
      grid[c.id] = c.inside ? globe(c, pose, cx, cy, rx, ry) : c.etched;
    }
    const split = pose.split > 0.025;
    let left = buffer.width,
      top = buffer.height,
      right = 0,
      bottom = 0;
    for (const c of cells) {
      const next = split ? channelSplit(c, pose) : grid[c.id];
      if (next === c.last) continue;
      c.last = next;
      stamp(next, c.px, c.py);
      left = min(left, c.px);
      top = min(top, c.py);
      right = max(right, c.px + cw);
      bottom = max(bottom, c.py + ch);
    }
    if (needsCommit) {
      // Changing either canvas dimension clears the displayed bitmap.
      // Keep the last frame on screen until its replacement is complete.
      if (canvas.width !== buffer.width) canvas.width = buffer.width;
      if (canvas.height !== buffer.height) canvas.height = buffer.height;
      ctx.putImageData(buffer, 0, 0);
      needsCommit = false;
    } else if (right > left) ctx.putImageData(buffer, 0, 0, left, top, right - left, bottom - top);
  }
  return {
    draw,
    // Each step prepares one ink or one column. The caller budgets the work
    // and may abandon a partial grid on resize, skip or tab suspension.
    *resize() {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      yield* typeset(width, height);
      yield* etch(width, height);
      needsCommit = true;
    },
  };
}

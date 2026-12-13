/* One independent focus response for the pupil, one damped rotation for
   the globe. Integrate in seconds so the same gesture works at 30 and 144 Hz. */
function createGaze() {
  let x = -0.54,
    y = -0.37,
    vx = 0,
    vy = 0,
    focus = 0,
    intent = null;
  let blinkStart = -1000,
    nextBlink = 3700,
    consecutive = 0,
    fixation = null,
    afterimage = 0,
    lastTear = -2000,
    wasMoving = false,
    lastReaction = -5000,
    touching = false;
  const unit = (t) => Math.max(0, Math.min(1, t));
  const smooth = (t) => {
    t = unit(t);
    return t * t * (3 - 2 * t);
  };
  const bound = (t) => Math.min(1, Math.max(-1, t));

  function aim(px, py, w, h, now, isTouch) {
    const radius = Math.min(0.385 * w, 0.74 * h);
    intent = {
      x: bound((px - w / 2) / radius),
      y: bound((py - h / 2) / Math.min(w * 0.35, h * 0.45)),
      time: now,
    };
    touching = isTouch;
  }
  function release() {
    intent = null;
    fixation = null;
  }
  function pose(now, dt, closing, still) {
    if (still) return { x: 0, y: 0, open: 1, pupil: 0.46, split: 0, phase: 0 };
    const t = now / 1000;
    if (touching && intent && now - intent.time > 3100) release();
    const idleX =
      now < 460
        ? -0.54
        : now < 1010
          ? 0.46
          : now < 2650
            ? 0.03
            : 0.5 * Math.sin(t * 1.41) + 0.11 * Math.sin(t * 3);
    const idleY = now < 460 ? -0.37 : now < 1010 ? -0.2 : now < 2650 ? 0.04 : 0.36 * Math.sin(t * 1.93);
    const tx = intent?.x ?? idleX,
      ty = intent?.y ?? idleY;
    const distance = Math.hypot(tx, ty * 0.72);
    // Keep velocity when the target reverses. A continuous sweep trails the
    // input by about five frames in a 30 fps recording.
    const delta = Math.min(0.095, Math.max(0, dt / 1000)),
      steps = Math.ceil(delta * 180);
    const omega = 11,
      damping = 0.86;
    for (let i = 0; i < steps; i++) {
      const h = delta / steps;
      vx += ((tx - x) * omega * omega - 2 * omega * damping * vx) * h;
      vy += ((ty - y) * omega * omega - 2 * omega * damping * vy) * h;
      x += vx * h;
      y += vy * h;
    }

    // Entering the centre excites the colour edges immediately. A reflex
    // needs a sustained fixation, so a quick pass through it won't blink.
    const near = 1 - smooth(distance / 0.37);
    if (!intent || distance > 0.117) fixation = null;
    else if (distance < 0.081 && fixation === null) fixation = now;
    if (fixation !== null && fixation - lastReaction > 2050 && now - fixation > 58) {
      lastReaction = fixation;
    }
    const reaction = now - lastReaction;
    focus += (1 - smooth(distance / 0.83) - focus) * (1 - Math.exp(-delta / 0.107));
    const stress = smooth((reaction - 65) / 191) * (1 - smooth((reaction - 336) / 258));
    const focusSplit = (1 - smooth((reaction - 303) / 351)) * (0.78 + 0.22 * Math.cos(t * 9) ** 2);
    // Fringe the edges very briefly as a saccade brakes. Keep it quiet
    // while stationary and gate the effect during rapid back-and-forth motion.
    const velocity = Math.hypot(vx, vy);
    if (velocity > 2.75) wasMoving = true;
    if (velocity < 2.17 && wasMoving) {
      if (intent && now - lastTear > 590 && reaction > 820) lastTear = now;
      wasMoving = false;
    }
    const burst = now - lastTear;
    const brake = 0.69 * smooth(burst / 39) * (1 - smooth((burst - 142) / 85));
    const approach = intent
      ? (1 - smooth((distance - 0.34) / 0.34)) *
        smooth(velocity / 0.43) *
        (1 - smooth((velocity - 1.6) / 1.65))
      : 0;
    afterimage += (approach - afterimage) * (1 - Math.exp(-delta / (approach > afterimage ? 0.062 : 0.104)));
    const firstLook = intent ? 0 : 0.39 * smooth((now - 1150) / 116) * (1 - smooth((now - 1300) / 144));
    const split = Math.max(0.73 * afterimage, brake, firstLook, focusSplit);
    const reflex = reaction >= 58 && reaction < 210 && lastReaction > blinkStart;
    if (!closing && now - blinkStart > 1130 && (reflex || now >= nextBlink)) {
      blinkStart = reflex ? lastReaction + 84 : now;
      // After a run of frequent fixations, the next natural blink comes sooner.
      consecutive = reflex ? Math.min(4, consecutive + 1) : 0;
      nextBlink = blinkStart + 3700 - consecutive ** 2 * 125;
    }
    const blink = now - blinkStart;
    let open = (0.19 + 0.81 * smooth(now / 360)) * (1 - smooth(blink / 76) + smooth((blink - 119) / 87));
    if (closing) open *= 1 - smooth(closing / 170);
    const pupil =
      0.538 -
      0.18 * focus -
      0.102 * stress * (0.62 + near * 0.38) +
      0.007 * Math.sin(t * 2.9) +
      0.004 * Math.sin(t * 7.9);
    return {
      x: x + 0.004 * Math.sin(7 * t),
      y: y + 0.006 * Math.cos(4.4 * t),
      open,
      pupil,
      split,
      phase: Math.floor(now / 71),
    };
  }
  return { aim, release, pose };
}

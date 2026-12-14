let press = false;
function build(w, h, dpr) {
  const grid = makeGrid(w, h, dpr);
  const land = lake ? makeLand(grid) : makePass(grid);
  const walk = lake ? makeWalk(grid, land) : null;
  if (lake) grid.ice = makeIce(grid, land, walk);
  const sign = makeSign(grid);
  const birds = makeBirds(grid);
  const weather = makeWeather(grid, sign.box);
  grid.seal();
  function render(t, focus = 0) {
    const u = frac(t / period),
      a = u * TAU;
    land.render(a);
    if (walk) walk.render(a);
    const changed = grid.flush();
    if (!season.classic) weather.trail(a);
    if (land.detail) land.detail(a);
    if (walk && walk.detail) walk.detail(a);
    birds(a);
    weather.draw(a);
    sign.render(a, focus, press);
    return changed;
  }
  return { render, weather, box: sign.box, cols: grid.cols, rows: grid.rows, grid, land, walk };
}
let current = null,
  playhead = 3.62,
  last = null,
  request = 0,
  stopped = reduced.matches,
  hover = false,
  keyboard = false,
  glow = 0,
  resizeId = 0;
let pending = null,
  updateId = 0,
  timer = 0;
const file = location.protocol === "file:";
const origin = file ? "*" : location.origin;
function applyClimate(d, h, c = false) {
  season = yearCycle.climate(d, h, c);
  if (current) current.weather.refresh();
}
function paint() {
  if (!current) return;
  const next = pending;
  if (next) {
    pending = null;
    if (abs(season.d - next.day) > 0.00001 || abs(season.h - next.hour) > 0.00001)
      applyClimate(next.day, next.hour);
  }
  current.render(playhead, glow);
  if (next && embedded)
    parent.postMessage(
      {
        kind: "rendered",
        id: next.id,
        scene: theme,
        ice: lake ? current.grid.ice.coverage : null,
        snow: season.snow,
      },
      origin,
    );
}
function updateSoon() {
  if ((!request || stopped) && !updateId)
    updateId = requestAnimationFrame(() => {
      updateId = 0;
      if (pending) paint();
    });
}
// The score follows the device clock. A sleeping tab skips all missed ticks.
function clock() {
  clearTimeout(timer);
  if (
    embedded ||
    initialTime.classic ||
    settings.has("qa") ||
    (!initialTime.localDay && !initialTime.localTime) ||
    document.hidden
  )
    return;
  const now = yearCycle.fromQuery(location.search);
  if (abs(now.day - season.d) > 0.0005 || abs(now.hour - season.h) > 0.0125) {
    pending = now;
    updateSoon();
  }
  timer = setTimeout(clock, 60050 - (Date.now() % 60000));
}
if (embedded) {
  action.target = "_top";
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent || (!file && e.origin !== origin)) return;
    const m = e.data;
    if (
      !m ||
      m.kind !== "calendar" ||
      m.scene !== theme ||
      !Number.isFinite(m.day) ||
      !Number.isFinite(m.hour)
    )
      return;
    pending = m;
    updateSoon();
  });
}
function tick(t) {
  if (stopped || !current || document.hidden || contrast.matches) {
    request = 0;
    last = null;
    return;
  }
  const dt = last === null ? 0 : min(0.101, max(0, t - last) / 1000);
  playhead = (playhead + dt) % period;
  last = t;
  const target = hover || keyboard ? 1 : 0;
  glow = mix(glow, target, 1 - exp(-14 * dt));
  if (abs(glow - target) < 0.0008) glow = target;
  paint();
  request = requestAnimationFrame(tick);
}
function cancel() {
  cancelAnimationFrame(request);
  request = 0;
  last = null;
}
function resume() {
  cancel();
  toggle.title = stopped ? "Play animation" : "Pause animation";
  toggle.setAttribute("aria-label", toggle.title);
  toggle.firstElementChild.textContent = stopped ? ">" : "II";
  if (!stopped && !document.hidden && current && !contrast.matches)
    request = requestAnimationFrame(tick);
  if (pending && !document.hidden) updateSoon();
}
function fit() {
  const { width, height } = stage.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = window.devicePixelRatio || 1;
  if (current && current.grid.width === width && current.grid.height === height && current.dpr === dpr)
    return;
  const v = build(width, height, dpr);
  v.dpr = dpr;
  current = v;
  const { x, y, w, h } = v.box;
  Object.assign(action.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
  paint();
  stage.classList.add("ready");
  toggle.hidden = false;
  resume();
  if (embedded && lake)
    parent.postMessage({ kind: "layout", scene: theme, ice: current.grid.ice.coverage }, origin);
}
function resize() {
  cancelAnimationFrame(resizeId);
  resizeId = requestAnimationFrame(fit);
}
function pause() {
  stopped = !stopped;
  focus();
  resume();
}
function focus() {
  if (stopped || reduced.matches) {
    glow = hover || keyboard ? 1 : 0;
    paint();
  }
}
action.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "touch") {
    hover = true;
    focus();
  }
});
action.addEventListener("pointerleave", () => {
  hover = false;
  focus();
});
action.addEventListener("focus", () => {
  keyboard = true;
  focus();
});
action.addEventListener("blur", () => {
  keyboard = false;
  press = false;
  focus();
});
function pressed(state) {
  if (press === state) return;
  press = state;
  paint();
}
action.addEventListener("pointerdown", (e) => {
  if (e.isPrimary && e.button === 0) pressed(true);
});
window.addEventListener("pointerup", () => pressed(false));
window.addEventListener("pointercancel", () => pressed(false));
action.addEventListener("keydown", (e) => {
  if (e.key === "Enter") pressed(true);
});
action.addEventListener("keyup", () => pressed(false));
window.addEventListener("blur", () => {
  hover = false;
  pressed(false);
  focus();
});
toggle.addEventListener("click", pause);
document.addEventListener("keydown", (e) => {
  if (
    e.key === " " &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.repeat &&
    e.target !== action &&
    e.target !== toggle
  ) {
    e.preventDefault();
    pause();
  }
});
document.addEventListener("visibilitychange", () => {
  resume();
  clock();
  if (pending) updateSoon();
});
window.addEventListener("pagehide", () => {
  cancel();
  clearTimeout(timer);
  cancelAnimationFrame(updateId);
  updateId = 0;
});
window.addEventListener("pageshow", () => {
  resume();
  clock();
  if (pending) updateSoon();
});
window.addEventListener("resize", resize);
if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);
if (reduced.addEventListener)
  reduced.addEventListener("change", () => {
    stopped = reduced.matches;
    focus();
    resume();
  });
if (contrast.addEventListener) contrast.addEventListener("change", resume);
if (canvas.getContext("2d", { alpha: false, willReadFrequently: true })) {
  fit();
  if (embedded) window.parent.postMessage({ kind: "ready", scene: theme }, origin);
  if (settings.has("qa")) {
    window.pathStudy = {
      get current() {
        return current;
      },
      get sky() {
        return season;
      },
      set(d, h = 12, c = false) {
        applyClimate(d, h, c);
        paint();
      },
      drawSeason(t, d, h, c = false) {
        applyClimate(d, h, c);
        cancel();
        stopped = true;
        playhead = t;
        glow = 0;
        return current.render(t, 0);
      },
      yearCycle,
      get state() {
        return {
          time: playhead,
          request,
          stopped,
          glow,
          press,
          c: current.cols,
          r: current.rows,
          period,
        };
      },
      draw(t, f = 0) {
        cancel();
        stopped = true;
        playhead = t;
        glow = f;
        return current.render(t, f);
      },
      build,
    };
  }
} else stage.classList.add("fallback");

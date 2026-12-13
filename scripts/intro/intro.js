/* The entry builder inlines this controller with the eye and gaze modules.
   A missing canvas, skipped intro or direct link cannot delay entry. */
const host = document.getElementById('studio-loader');
const url = new URL(location.href);
const preview = url.searchParams.get('intro') === 'eye';
if (
  !/^\/(?:ro|ru)?$/.test(url.pathname) ||
  url.searchParams.has('view') ||
  url.searchParams.get('intro') === 'off'
) {
  host.remove();
  return;
}
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const ink = host.querySelector('canvas');
const action = host.querySelector('button');
const label = host.querySelector('[role=status]');
const progress = host.querySelector('progress');
const count = host.querySelector('output');
const hint = host.querySelector('.intro-hint');
const saved = document.documentElement.lang;
const copy = {
  en: ['Loading', 'Skip intro', 'Enter studio', 'Move your cursor', 'Drag to look around', 'Studio ready'],
  ro: [
    'Se încarcă',
    'Sari peste intro',
    'Intră în studio',
    'Mișcă cursorul',
    'Glisează pentru a privi în jur',
    'Studioul e gata',
  ],
  ru: [
    'Загрузка',
    'Пропустить',
    'Войти в студию',
    'Двигайте курсор',
    'Ведите пальцем по экрану',
    'Студия готова',
  ],
};
const [loading, skip, enter, mouse, touch, readyText] = copy[saved] || copy.en;
host.lang = copy[saved] ? saved : 'en';
label.textContent = loading;
action.querySelector('span').textContent = skip;
hint.textContent = matchMedia('(pointer:coarse)').matches ? touch : mouse;
const listeners = new AbortController();
const listen = (target, type, fn, options = {}) =>
  target.addEventListener(type, fn, { ...options, signal: listeners.signal });
const born = performance.now();
const duration = 1750;
let engine = null,
  frame = 0,
  timer = 0,
  last = -100,
  end = 0;
const gaze = createGaze();
let finish,
  skipped = false,
  done = false,
  closing = false,
  preparing = false,
  pendingSize = true;
let loaded = 0;
const update = () => {
  progress.value = Math.min(++loaded, progress.max);
  count.textContent = Math.floor((progress.value * 100) / progress.max) + '%';
};
listen(
  document,
  'load',
  ({ target }) => {
    if (!finish && target.matches?.('script[data-studio-core]')) update();
  },
  { capture: true }
);
function stopDrawing() {
  cancelAnimationFrame(frame);
  frame = 0;
  engine = null;
  ink.width = ink.height = 1;
}
function dispose() {
  done = true;
  clearTimeout(timer);
  stopDrawing();
  listeners.abort();
  host.remove();
  delete window.portfolioIntro;
  delete window.portfolioLoader;
}
function leave(reason) {
  if (done || !finish) return;
  const handoff = finish;
  finish = null;
  dispose();
  handoff(reason);
}
function depart() {
  if (!finish || done || closing) return;
  if (skipped || motion.matches || !engine || document.hidden) {
    return leave(skipped ? 'skip' : motion.matches ? 'reduced' : 'ready');
  }
  if (preview) return;
  const wait = born + duration - performance.now();
  if (wait > 0) {
    timer = setTimeout(depart, wait);
    return;
  }
  closing = true;
  end = performance.now();
  host.dataset.closing = 'true';
  timer = setTimeout(() => leave('blink'), 190);
  requestDraw();
}
function dismiss() {
  if (done) return;
  skipped = true;
  if (finish) {
    leave('skip');
    return;
  }
  stopDrawing();
  ink.hidden = action.hidden = hint.hidden = true;
}
function ready(callback, images) {
  finish = callback;
  progress.max = document.querySelectorAll('script[data-studio-core]').length + images.length;
  loaded = progress.max - images.length - 1;
  update();
  // The progress counter measures loaded core scripts and the three clickable objects.
  // Stop waiting for the images after a short grace period, even if a request stalls.
  if (skipped || !engine || (!preview && (motion.matches || document.hidden))) return depart();
  let remaining = images.length;
  let announced = false;
  function show() {
    if (done || announced) return;
    announced = true;
    clearTimeout(timer);
    if (remaining === 0) label.textContent = readyText;
    if (preview) {
      if (motion.matches) hint.textContent = readyText;
      action.querySelector('span').textContent = enter;
      host.dataset.preview = 'true';
      return;
    }
    depart();
  }
  const settled = () => {
    update();
    if (--remaining === 0) {
      if (announced) label.textContent = readyText;
      else show();
    }
  };
  timer = setTimeout(show, Math.max(250, Math.min(1000, born + duration - performance.now())));
  for (const image of images) {
    if (image.complete) settled();
    else {
      const respond = () => {
        image.removeEventListener('load', respond);
        image.removeEventListener('error', respond);
        settled();
      };
      listen(image, 'load', respond);
      listen(image, 'error', respond);
    }
  }
  if (!images.length) show();
}
function requestDraw() {
  if (!frame && !preparing && engine && !done && !document.hidden) frame = requestAnimationFrame(draw);
}
// Keep skip, resize and keyboard events responsive during the first engraving.
async function prepare() {
  let deadline = performance.now() + 12;
  for (const _ of engine.resize()) {
    if (performance.now() < deadline) continue;
    if (typeof globalThis.scheduler?.yield === 'function') await globalThis.scheduler.yield();
    else await new Promise((resolve) => setTimeout(resolve, 0));
    if (!engine || done || pendingSize || document.hidden) {
      pendingSize = true;
      return;
    }
    deadline = performance.now() + 12;
  }
}
async function draw(now) {
  frame = 0;
  if (!engine || document.hidden || done) return;
  try {
    if (pendingSize) {
      pendingSize = false;
      preparing = true;
      try {
        await prepare();
      } finally {
        preparing = false;
      }
      if (!engine || done || document.hidden) return;
      if (pendingSize) return requestDraw();
      now = performance.now();
    } else if (now - last < 14 && !motion.matches) return requestDraw();
    const still = motion.matches;
    const elapsed = Math.max(0, now - born),
      dt = Math.max(0, now - last);
    last = now;
    const pose = gaze.pose(elapsed, dt, closing ? Math.max(0.01, now - end) : 0, still);
    engine.draw(pose);
    if (!still) requestDraw();
  } catch (error) {
    console.warn('Eye renderer unavailable', error);
    ink.hidden = true;
    // Art is optional. Recovery and the site's navigation never depend on a 2D context.
    stopDrawing();
    if (finish) leave('art-unavailable');
  }
}
function look(event) {
  if (motion.matches || !engine) return;
  gaze.aim(
    event.clientX,
    event.clientY,
    innerWidth,
    innerHeight,
    performance.now() - born,
    event.pointerType !== 'mouse'
  );
  requestDraw();
}
listen(host, 'pointerleave', (event) => {
  if (event.pointerType === 'mouse') gaze.release();
});
listen(host, 'pointermove', look, { passive: true });
listen(host, 'pointerdown', look, { passive: true });
listen(action, 'click', dismiss);
listen(
  window,
  'keydown',
  (event) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      !['Escape', 'Enter', ' '].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    dismiss();
  },
  { capture: true }
);
listen(window, 'resize', () => {
  pendingSize = true;
  requestDraw();
});
listen(document, 'visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else requestDraw();
});
listen(motion, 'change', () => {
  if (!preview && motion.matches && finish) return leave('reduced');
  hint.textContent = motion.matches ? readyText : matchMedia('(pointer:coarse)').matches ? touch : mouse;
  requestDraw();
});
window.portfolioIntro = { preview, ready, dispose };
window.portfolioLoader = Object.freeze({
  getState: () => ({
    ready: false,
    phase: closing ? 'closing' : preview && finish ? 'preview' : 'loading',
    value: progress.value,
    total: progress.max,
  }),
});
try {
  if (preview || !motion.matches) engine = createAsciiEye(ink);
} catch {}
if (engine) requestDraw();
else {
  ink.hidden = true;
  hint.hidden = true;
}

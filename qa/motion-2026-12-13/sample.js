// Sample the scene's own numeric state, never read layout in the timing loop.
(() => {
  const root = document.getElementById('studio-home');
  const screen = document.getElementById('studio-about');
  const image = root.querySelector('.desk-phone .desk-cutout img');
  const round = (n) => Math.round(n * 100) / 100;
  let frames, events, start, end, frame;
  const long = [],
    shift = [];
  for (const type of ['long-animation-frame', 'layout-shift']) {
    if (!PerformanceObserver.supportedEntryTypes?.includes(type)) continue;
    new PerformanceObserver((batch) => {
      for (const item of batch.getEntries()) {
        if (type === 'layout-shift') shift.push([item.startTime, item.value, item.hadRecentInput]);
        else
          long.push([
            item.startTime,
            item.duration,
            item.blockingDuration,
            ...item.scripts.map((s) => [
              s.sourceURL?.split('/').pop(),
              s.sourceFunctionName,
              round(s.duration),
              round(s.forcedStyleAndLayoutDuration),
            ]),
          ]);
      }
    }).observe({ type });
  }
  const elapsed = () => round(performance.now() - start);
  const event = (name, value) => {
    if (end === null) events.push([elapsed(), name, value]);
  };
  for (const name of ['entryintent', 'entrystate', 'entrysettled', 'phoneview', 'safearea']) {
    addEventListener('portfolio:' + name, (e) =>
      event(name, e.detail?.mode || e.detail?.target || e.detail?.view)
    );
  }
  const file = (img) => img.currentSrc?.split('/').pop();
  new MutationObserver((list) => {
    if (end === null)
      for (const record of list) event(record.attributeName, screen.getAttribute(record.attributeName));
  }).observe(screen, { attributes: true, attributeFilter: ['hidden', 'data-visible'] });
  image.addEventListener('load', () => event('phone-image', file(image)));
  function sample() {
    const state = portfolioComposition.getState();
    const p = state.poses.find((o) => o.name === 'phone');
    frames.push([
      elapsed(),
      round(p.scale * 1000) / 1000,
      round(p.x),
      round(p.y),
      round(p.angle),
      state.phase,
    ]);
    if (end === null) frame = requestAnimationFrame(sample);
  }
  addEventListener(
    'click',
    () => {
      if (!window.armed) return;
      window.armed = false;
      start = performance.now();
      end = null;
      frames = [];
      events = [];
      sample();
    },
    true
  );
  window.readFlight = () => {
    end = performance.now();
    cancelAnimationFrame(frame);
    const r = screen.getBoundingClientRect(),
      t = image.getBoundingClientRect();
    const rect = (el) => {
      const b = el.getBoundingClientRect();
      return [round(b.x), round(b.y), round(b.width), round(b.height)];
    };
    const focused = document.activeElement;
    return {
      frames,
      events,
      start: round(start),
      long: long
        .filter(([t, d]) => t + d >= start && t < end)
        .map(([t, ...rest]) => [round(t - start), ...rest]),
      shift: shift.filter(([t]) => t >= start && t < end).map(([t, ...rest]) => [round(t - start), ...rest]),
      net: performance
        .getEntriesByType('resource')
        .filter((r) => r.startTime >= start && r.startTime < end)
        .map((r) => [round(r.startTime - start), file({ currentSrc: r.name }), round(r.responseEnd - start)]),
      active: [focused.id || focused.className, focused.matches(':focus-visible')],
      phone: file(image),
      target: [round(t.width * devicePixelRatio), round(t.height * devicePixelRatio)],
      labels: [...document.querySelectorAll('.about-profile-summary, .about-phone-footer')].map(rect),
      pane: rect(screen),
      offset: [
        round(innerWidth / 2 - r.left - r.width / 2),
        round(r.y - document.querySelector('#about-control').getBoundingClientRect().bottom),
      ],
      photos: [...screen.querySelectorAll('img')]
        .filter((i) => i.currentSrc)
        .map((i) => [file(i), i.naturalWidth, round(i.getBoundingClientRect().width * devicePixelRatio)]),
      viewport: [innerWidth, innerHeight, devicePixelRatio],
    };
  };
})();

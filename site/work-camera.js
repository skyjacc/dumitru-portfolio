/* A board in CSS pixels. Persist only the world centre and scale, never DOM coordinates. */
(() => {
  const overview = Object.freeze({ x: 0, y: 0, zoom: 1 });
  const fitScale = 0.32;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function rect(x, y, width, height) {
    return {
      x,
      y,
      left: x - width / 2,
      top: y - height / 2,
      right: x + width / 2,
      bottom: y + height / 2,
      width,
      height,
    };
  }
  function frameFor(count, safe, width, height) {
    const top = safe && safe.width === width && safe.height === height ? safe.top : width <= 900 ? 142 : 80;
    const short = height <= 520,
      compact = width < 600;
    const available = Math.max(100, height - top - (short ? 45 : compact ? 61 : 70));
    const cols = width > height * 1.12 || (short && width > 490) ? 3 : 2;
    const rows = Math.ceil(count / cols);
    const gap = cols === 3 ? clamp(width * 0.072, 32, 144) : clamp(width * 0.16, 58, 120);
    const pad = clamp(width * 0.066, 18, 120);
    const roomX = (width - 2 * pad - gap * (cols - 1)) / cols;
    const pitchY = available / rows;
    const caption = short ? 21 : compact ? 26 : 34;
    const card = Math.floor(Math.max(66, Math.min(roomX, (pitchY - caption - 12) * 1.37, width * 0.39, 440)));
    const photo = Math.round(card * (short ? 0.6 : 0.64));
    const pitchX = card + gap;
    const x = width / 2,
      y = top + available / 2;
    const bounds = Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / cols),
        col = i % cols;
      const rowCount = Math.min(cols, count - row * cols);
      const dx = (col - (rowCount - 1) / 2) * pitchX;
      const swing = short ? 0 : Math.min(pitchY * 0.096, Math.max(0, (pitchY - photo - caption - 22) / 2));
      const dy =
        (row - (rows - 1) / 2) * pitchY +
        (cols === 2 ? (col ? 1 : -1) : col === 1 ? (row ? 1 : -1) : 0) * swing;
      return { dx, dy };
    });
    return {
      x,
      y,
      top,
      width,
      height,
      card,
      photo,
      caption,
      bounds,
      available,
      walkingLane: cols === 2 ? gap : null,
    };
  }
  function create(board, links, notify) {
    let frame = frameFor(links.length, null, innerWidth, innerHeight);
    let camera = { ...overview },
      geometry,
      drawing = 0,
      frameRequest = 0,
      restTimer = 0,
      active = false;
    const pointers = new Map();
    let drag = false,
      blockClick = false,
      previousSpan = null;
    const isDefault = () => camera.zoom === 1 && !camera.x && !camera.y;
    function project() {
      drawing = 0;
      const { x, y, card, photo, caption, bounds } = frame,
        { zoom } = camera;
      const unit = zoom * fitScale,
        cx = x - camera.x * unit,
        cy = y - camera.y * unit;
      board.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0) scale(' + zoom + ')';
      const projects = links.map((el, i) => {
        const at = bounds[i],
          px = cx + at.dx * zoom,
          py = cy + at.dy * zoom;
        return {
          key: el.dataset.caseLink,
          x: px,
          y: py,
          bounds: rect(px, py, (card + 10) * zoom, (photo + caption + 10) * zoom),
        };
      });
      geometry = {
        x: cx,
        y: cy,
        unitScale: unit,
        walkingLane: frame.walkingLane,
        camera: { ...camera },
        projects,
        front: null,
      };
      notify(geometry, !isDefault());
    }
    function layout() {
      frameRequest = 0;
      frame = frameFor(links.length, window.portfolioSafeArea, innerWidth, innerHeight);
      const { bounds, card, photo, caption } = frame;
      board.style.setProperty('--card-width', card + 'px');
      board.style.setProperty('--print-height', photo + 'px');
      board.style.setProperty('--caption-height', caption + 'px');
      for (const [i, el] of links.entries()) {
        el.style.left = bounds[i].dx + 'px';
        el.style.top = bounds[i].dy + 'px';
      }
      restore(camera);
    }
    function scheduleLayout() {
      if (active && !frameRequest) frameRequest = requestAnimationFrame(layout);
    }
    function bounded(value) {
      if (
        !Number.isFinite(value?.x) ||
        !Number.isFinite(value?.y) ||
        !Number.isFinite(value?.zoom) ||
        value.zoom <= 0
      )
        return { ...overview };
      const zoom = clamp(value.zoom, 0.36, 4.5);
      const dx = (frame.width * (0.48 + 0.22 / zoom)) / fitScale,
        dy = (frame.available * (0.48 + 0.22 / zoom)) / fitScale;
      const limit = (v, d) => (Math.abs(v) < 0.001 ? 0 : clamp(v, -d, d));
      return { x: limit(value.x, dx), y: limit(value.y, dy), zoom: Math.abs(zoom - 1) < 0.00001 ? 1 : zoom };
    }
    function restore(value) {
      cancelAnimationFrame(drawing);
      camera = bounded(value);
      project();
    }
    function settle() {
      clearTimeout(restTimer);
      restTimer = 0;
      if (drawing) {
        cancelAnimationFrame(drawing);
        project();
      }
      dispatchEvent(new CustomEvent('portfolio:camerarest'));
    }
    function move(next) {
      camera = bounded(next);
      if (!drawing) drawing = requestAnimationFrame(project);
      clearTimeout(restTimer);
      restTimer = setTimeout(settle, 110);
    }
    function zoomAt(x, y, ratio, dx = 0, dy = 0) {
      const z = clamp(camera.zoom * ratio, 0.36, 4.5);
      const offset = (v, c, delta) => (v - c - delta) / (camera.zoom * fitScale) - (v - c) / (z * fitScale);
      move({ x: camera.x + offset(x, frame.x, dx), y: camera.y + offset(y, frame.y, dy), zoom: z });
    }
    function reset() {
      restore(overview);
      settle();
    }
    function hide() {
      active = false;
      pointers.clear();
      drag = blockClick = false;
      previousSpan = null;
      delete board.dataset.drag;
      clearTimeout(restTimer);
      cancelAnimationFrame(frameRequest);
      cancelAnimationFrame(drawing);
      frameRequest = drawing = restTimer = 0;
    }
    function show(saved) {
      active = true;
      camera = saved || overview;
      layout();
    }
    const area = board.parentElement;
    const valid = () => active && document.body.dataset.entry === 'work';
    const point = (e) => ({ x: e.clientX, y: e.clientY });
    const pair = () => {
      const [a, b] = pointers.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(4, Math.hypot(a.x - b.x, a.y - b.y)) };
    };
    area.addEventListener('pointerdown', (e) => {
      if (!valid() || e.button !== 0) return;
      // A completed pinch can leave a synthetic click to suppress, but a new
      // pointer is a fresh gesture, including on the reset button.
      if (!pointers.size) drag = blockClick = false;
      if (e.target.closest('button')) return;
      pointers.set(e.pointerId, point(e));
      if (pointers.size === 2) {
        drag = blockClick = true;
        previousSpan = pair();
      }
    });
    area.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev || !valid()) return;
      const x = e.clientX,
        y = e.clientY;
      if (!drag && Math.hypot(x - prev.x, y - prev.y) < 5) return;
      drag = blockClick = true;
      board.dataset.drag = 'true';
      // Capture after crossing the threshold so normal taps still activate real links.
      if (!area.hasPointerCapture(e.pointerId) && e.buttons) area.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x, y });
      if (pointers.size > 1) {
        const next = pair(),
          last = previousSpan || next;
        zoomAt(next.x, next.y, next.span / last.span, next.x - last.x, next.y - last.y);
        previousSpan = next;
      } else zoomAt(x, y, 1, x - prev.x, y - prev.y);
    });
    function end(e) {
      if (!pointers.delete(e.pointerId)) return;
      previousSpan = pointers.size > 1 ? pair() : null;
      if (pointers.size) return;
      delete board.dataset.drag;
      if (drag) settle();
      drag = false;
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(type, end);
    area.addEventListener('pointerleave', (e) => {
      if (!area.hasPointerCapture(e.pointerId)) end(e);
    });
    area.addEventListener(
      'click',
      (e) => {
        if (!blockClick || !e.detail || e.target.closest('button')) return;
        e.preventDefault();
        e.stopPropagation();
        blockClick = false;
      },
      true
    );
    // The resident floats above the board. Its hit strokes must not block zoom.
    window.addEventListener(
      'wheel',
      (e) => {
        if (!valid() || e.metaKey || e.ctrlKey || !e.target.closest?.('.work-space,#work-companion')) return;
        e.preventDefault();
        const step = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
        zoomAt(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY * step, -360, 360) * 0.00105));
      },
      { passive: false }
    );
    let tabbing = false;
    document.addEventListener(
      'keydown',
      (e) => {
        tabbing = e.key === 'Tab';
      },
      true
    );
    document.addEventListener(
      'pointerdown',
      () => {
        tabbing = false;
      },
      true
    );
    area.addEventListener('focusin', (event) => {
      const el = event.target.closest('a');
      if (!tabbing || !valid() || !el || !el.matches(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      if (r.left < 8 || r.top < frame.top || r.right > innerWidth - 8 || r.bottom > innerHeight - 48) reset();
    });
    document.addEventListener('keydown', (e) => {
      if (
        !valid() ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest?.('button,input,textarea,select,dialog,[contenteditable=true]')
      )
        return;
      const delta = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowRight: [1, 0],
        ArrowLeft: [-1, 0],
        KeyA: [-1, 0],
        KeyD: [1, 0],
        KeyW: [0, -1],
        KeyS: [0, 1],
      }[e.code];
      if (delta) zoomAt(frame.x, frame.y, 1, -delta[0] * 52, -delta[1] * 52);
      else if (['+', '=', '-'].includes(e.key)) zoomAt(frame.x, frame.y, e.key === '-' ? 0.83 : 1.2);
      else if (e.key === '0') reset();
      else return;
      e.preventDefault();
    });
    addEventListener('resize', scheduleLayout);
    addEventListener('portfolio:safearea', scheduleLayout);
    return {
      show,
      hide,
      reset,
      layout,
      get camera() {
        return { ...camera };
      },
      get geometry() {
        return geometry;
      },
      get moving() {
        return !!(drag || drawing || restTimer);
      },
      fitScale,
      overview,
    };
  }
  window.createWorkCamera = create;
})();

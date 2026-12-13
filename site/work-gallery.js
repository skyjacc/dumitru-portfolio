/* The overview and case viewer share the same small, translated catalogue. */
(() => {
  const i18n = window.portfolioI18n;
  const projects = window.__portfolioEntryRecovery.gallery().map(i18n.project);
  const byKey = new Map(projects.map((p) => [p.key, p]));
  const root = document.getElementById('portfolio-root');
  const publish = (type) => dispatchEvent(new CustomEvent('portfolio:' + type));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const copy = { en: 'Reset view', ro: 'Resetează vederea', ru: 'Общий вид' };
  let active = false,
    project = null,
    animating = false,
    animation = null,
    token = 0,
    companion;
  root.innerHTML = `
    <section class="work-space" hidden>
      <h1 class="sr-only" tabindex="-1"></h1>
      <div class="work-board"></div>
      <button type="button" class="work-reset" hidden></button>
    </section>
    <section class="case-view" hidden></section>`;
  const area = root.querySelector('.work-space');
  const board = area.querySelector('.work-board');
  const reset = area.querySelector('.work-reset');
  const detail = root.querySelector('.case-view');
  const links = projects.map((item, i) => {
    const link = document.createElement('a');
    link.dataset.caseLink = item.key;
    link.href = i18n.url(item.key);
    link.draggable = false;
    link.className = 'work-print';
    link.innerHTML = `<span class="print-paper">
      <span class="print-cover"><img alt="" decoding="async" draggable="false"></span>
      <span class="print-caption"><span></span><small aria-hidden="true">${String(i + 1).padStart(2, '0')}</small></span>
    </span>`;
    board.append(link);
    return link;
  });
  const camera = window.createWorkCamera(board, links, (_, changed) => {
    if (reset.hidden === changed) {
      reset.hidden = !changed;
      area.dataset.zoomed = String(changed);
    }
    publish('boardframe');
  });
  reset.onclick = () => {
    const keyboard = reset.matches(':focus-visible');
    camera.reset();
    if (keyboard) links[0].focus({ preventScroll: true });
  };
  const viewer = window.createCaseViewer(detail, () => {
    publish('gallerychange');
    publish('boardframe');
    followMedia();
    publish('materialchange');
  });
  function localize() {
    area.querySelector('h1').textContent = i18n.t('ui.work');
    reset.textContent = copy[i18n.locale] || copy.en;
    links.forEach((link, i) => {
      link.href = i18n.url(projects[i].key);
      link.querySelector('.print-caption span').textContent = projects[i].name;
    });
  }
  localize();
  i18n.subscribe(localize);
  function loadCompanion() {
    // The board remains usable if optional illustration modules are unavailable.
    companion ??= Promise.all([import('/studio-character-rig.js'), import('/studio-character-life.js')])
      .then(() => import('/studio-companion.js'))
      .catch(() => {
        companion = null;
      });
  }
  function windowBounds() {
    const safe = window.portfolioSafeArea;
    if (!safe || !active || !project) return;
    detail.style.setProperty('--case-top', Math.round(safe.top) + 'px');
    detail.style.setProperty('--case-bottom', Math.max(0, innerHeight - Math.round(safe.bottom)) + 'px');
    publish('boardframe');
  }
  // Align the arrows and caption with the visible media, including short, wide shots.
  const mediaLayout = new ResizeObserver(() => {
    if (!project || !active) return;
    const track = detail.querySelector('.case-track').getBoundingClientRect();
    const media = viewer.selected();
    document.documentElement.style.setProperty('--media-center', track.top + track.height / 2 + 'px');
    detail.style.setProperty(
      '--caption-shift',
      Math.max(0, (track.height - media.offsetHeight) / 2 - 12) + 'px'
    );
    publish('boardframe');
  });
  function followMedia() {
    mediaLayout.disconnect();
    if (project) {
      mediaLayout.observe(viewer.selected());
      mediaLayout.observe(detail.querySelector('.case-track'));
    }
  }
  function geometry() {
    if (!active) return null;
    if (!project) return camera.geometry;
    const rect = viewer.selected()?.getBoundingClientRect();
    if (!rect) return null;
    return {
      projects: [],
      front: {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        index: viewer.index,
        key: project.key,
      },
    };
  }
  function snapshot() {
    if (!active) return {};
    if (project) return { materialIndex: viewer.index, returnCamera: camera.camera };
    return { camera: camera.camera, cameraSettled: true };
  }
  function hide() {
    ++token;
    animation?.cancel();
    animation = null;
    active = animating = false;
    mediaLayout.disconnect();
    camera.hide();
    area.hidden = true;
    viewer.hide();
    project = null;
    publish('gallerychange');
  }
  function reveal(target, from) {
    const end = target.getBoundingClientRect();
    let transform = 'translateY(12px) scale(.978)';
    if (from && end.width && end.height) {
      const x = from.left + from.width / 2 - end.left - end.width / 2;
      const y = from.top + from.height / 2 - end.top - end.height / 2;
      transform = 'translate(' + x + 'px,' + y + 'px) scale(' + Math.min(1.3, from.width / end.width) + ')';
    }
    return target.animate(
      [
        { opacity: from ? 0.65 : 0, transform },
        { opacity: 1, transform: 'none' },
      ],
      { duration: from ? 345 : 265, easing: 'cubic-bezier(.2,.8,.25,1)' }
    );
  }
  async function show(scene, { initial = false } = {}) {
    const turn = ++token;
    const previous = project;
    const next = byKey.get(scene.key) || null;
    const from =
      active && next && !previous
        ? links[projects.indexOf(next)].querySelector('.print-cover').getBoundingClientRect()
        : null;
    animation?.cancel();
    animation = null;
    active = true;
    animating = !initial && !motion.matches && !document.hidden && typeof area.animate === 'function';
    project = next;
    loadCompanion();
    if (project) {
      camera.hide();
      area.hidden = true;
      viewer.show(project, scene.materialIndex);
    } else {
      viewer.hide();
      links.forEach((link, i) => {
        const image = link.querySelector('img');
        if (i === 0) image.fetchPriority = 'high';
        if (!image.hasAttribute('src')) image.src = '/assets/previews/' + projects[i].key + '.webp';
      });
      area.hidden = false;
      camera.show(scene.cameraSettled ? scene.camera : camera.overview);
    }
    publish('gallerychange');
    windowBounds();
    followMedia();
    if (animating) {
      animation = reveal(project ? viewer.selected() : area, from);
      await animation.finished.catch(() => {});
      if (turn !== token) return;
      animation = null;
      animating = false;
      publish('gallerychange');
    }
    publish('boardframe');
  }
  addEventListener('portfolio:safearea', windowBounds);
  addEventListener('portfolio:navigate', ({ detail }) => {
    if (project && detail?.action === 'material') viewer.navigate(detail);
  });
  const finishMotion = () => {
    if (document.hidden || motion.matches) animation?.finish();
  };
  document.addEventListener('visibilitychange', finishMotion);
  motion.addEventListener('change', finishMotion);
  if (window.__residentViewer) loadCompanion();
  window.portfolioWorkGeometry = geometry;
  window.portfolioGallery = Object.freeze({
    projects,
    has: (key) => byKey.has(key),
    show,
    hide,
    snapshot,
    reset: camera.reset,
    ready: true,
  });
  window.portfolioRuntime = Object.freeze({
    ready: true,
    projects: projects.map((p) => p.key),
    get focusedKey() {
      return project?.key || null;
    },
    get materialCount() {
      return project?.images.length || 0;
    },
    get materialIndex() {
      return project ? viewer.index : 0;
    },
    get moving() {
      return animating || camera.moving;
    },
    get workOverviewActive() {
      return active && !project;
    },
    get camera() {
      return camera.camera;
    },
    get returnCamera() {
      return project ? camera.camera : null;
    },
    workOverviewCamera: camera.overview,
    fitScale: camera.fitScale,
  });
})();

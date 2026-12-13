/* A native horizontal track. Load only the selected source at full size. */
(() => {
  const i18n = window.portfolioI18n;
  const labels = {
    en: ['Carousel', 'Slide', 'Enlarge', 'Close', 'Actual size', 'Fit to screen'],
    ro: ['Carusel', 'Diapozitiv', 'Mărește', 'Închide', 'Mărime reală', 'Încadrează'],
    ru: ['Карусель', 'Слайд', 'Увеличить', 'Закрыть', 'Исходный размер', 'Вписать в экран'],
  };
  const words = () => labels[i18n.locale] || labels.en;
  const number = (n) => String(n + 1).padStart(2, '0');
  function create(section, update) {
    section.innerHTML = `
      <div class="case-caption"><h1 id="case-title" tabindex="-1"></h1><p></p></div>
      <div class="case-track"></div>
      <div class="case-line"><span></span><p></p></div>
      <dialog class="case-zoom" closedby="any" aria-labelledby="zoom-title">
        <form method="dialog"><h1 id="zoom-title"></h1><button type="button" class="zoom-toggle"></button><button autofocus type="submit"></button></form>
        <div class="zoom-scroll" tabindex="0"><img alt=""></div>
      </dialog>`;
    section.setAttribute('aria-labelledby', 'case-title');
    const track = section.querySelector('.case-track');
    const dialog = section.querySelector('dialog'),
      full = dialog.querySelector('img');
    const toggle = dialog.querySelector('.zoom-toggle');
    const pane = dialog.querySelector('.zoom-scroll');
    let project,
      index = 0,
      frame = 0,
      debounce = 0;
    const selected = () => track.children[index]?.firstElementChild;
    const pause = () => track.querySelectorAll('video').forEach((media) => media.pause());
    function expand(source) {
      full.src = source.src;
      full.alt = source.alt;
      dialog.querySelector('h1').textContent = source.alt;
      dialog.querySelector('[type=submit]').textContent = words()[3];
      dialog.showModal();
      setSize(matchMedia('(max-width:680px)').matches && project.sizes[index][0] > 700);
    }
    function setSize(actual) {
      toggle.textContent = words()[actual ? 5 : 4];
      pane.dataset.actual = String(actual);
      pane.scrollTo(0, 0);
    }
    toggle.onclick = () => setSize(pane.dataset.actual !== 'true');
    dialog.addEventListener('close', () => {
      if (!dialog.open) full.removeAttribute('src');
    });
    function slideAt(i) {
      const slide = document.createElement('div'),
        url = project.images[i];
      const isMovie = url.endsWith('.mp4');
      const surface = document.createElement(isMovie ? 'video' : 'button');
      slide.className = 'case-slide';
      slide.setAttribute('role', 'group');
      const [width, height] = project.sizes[i];
      surface.className = 'case-media';
      surface.style.setProperty('--ratio', width / height);
      surface.style.backgroundImage = 'url("/assets/previews/' + project.key + '-' + i + '.webp")';
      if (isMovie) {
        surface.controls = true;
        surface.muted = true;
        surface.playsInline = true;
        surface.preload = 'none';
        surface.width = width;
        surface.height = height;
      } else {
        surface.type = 'button';
        surface.setAttribute('aria-haspopup', 'dialog');
        const image = new Image(width, height);
        image.draggable = false;
        image.decoding = 'async';
        image.addEventListener('load', () => (surface.dataset.loaded = 'true'));
        image.addEventListener('error', () => (surface.dataset.failed = 'true'));
        surface.append(image);
        surface.onclick = () => {
          if (image.naturalWidth) expand(image);
        };
      }
      slide.append(surface);
      return slide;
    }
    function loadSource(i) {
      const surface = track.children[i]?.firstElementChild;
      if (!surface || surface.dataset.requested) return;
      surface.dataset.requested = 'true';
      const url = project.images[i];
      if (surface.tagName === 'VIDEO') {
        if (project.posters[i]) surface.poster = project.posters[i];
        surface.src = url;
      } else {
        const image = surface.firstElementChild;
        if (i === 0) {
          const cover = i18n.cover(project);
          image.fetchPriority = 'high';
          image.sizes = cover.sizes;
          image.srcset = cover.srcset;
        }
        image.src = url;
      }
    }
    function caption() {
      section.querySelector('.case-line span').textContent =
        number(index) + ' / ' + String(project.images.length).padStart(2, '0');
      section.querySelector('.case-line p').textContent = project.materialLabels[index];
    }
    function localize() {
      if (!project) return;
      section.setAttribute('aria-roledescription', words()[0]);
      section.querySelector('.case-caption h1').textContent = project.name;
      section.querySelector('.case-caption p').textContent = project.description;
      [...track.children].forEach((slide, i) => {
        const alt = i18n.copy.pages[project.key].alt[i];
        slide.setAttribute('aria-roledescription', words()[1]);
        slide.setAttribute('aria-label', i + 1 + ' / ' + project.images.length);
        const surface = slide.firstElementChild;
        const image = surface.querySelector('img');
        if (image) image.alt = alt;
        surface.setAttribute('aria-label', image ? words()[2] + ' · ' + alt : alt);
      });
      caption();
    }
    function activate(i) {
      loadSource(i);
      if (i === index) return;
      pause();
      index = i;
      caption();
      update(index);
    }
    function align(i) {
      const slide = track.children[i];
      if (!slide) return;
      track.scrollLeft = slide.offsetLeft;
    }
    function navigate({ step, index: target }) {
      if (!project || dialog.open) return;
      const count = track.children.length;
      const next = target ?? (index + step + count) % count;
      if (!Number.isInteger(next) || next === index || next < 0 || next >= count) return;
      align(next);
      activate(next);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        selected().animate?.(
          [
            { opacity: 0.63, transform: 'scale(.985)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 165, easing: 'ease-out' }
        );
    }
    function nearest() {
      frame = 0;
      if (!project || !track.clientWidth) return;
      const position = track.scrollLeft / track.clientWidth;
      const i = Math.max(0, Math.min(track.children.length - 1, Math.round(position)));
      loadSource(i);
      if (Math.abs(position - i) < 0.01) activate(i);
    }
    track.addEventListener(
      'scroll',
      () => {
        if (!frame) frame = requestAnimationFrame(nearest);
        if (!('onscrollend' in track)) {
          clearTimeout(debounce);
          debounce = setTimeout(nearest, 125);
        }
      },
      { passive: true }
    );
    track.addEventListener('scrollend', nearest);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause();
    });
    const observer = new ResizeObserver(() => {
      if (project) align(index);
    });
    function hide() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(debounce);
      frame = 0;
      pause();
      if (dialog.open) dialog.close();
      project = null;
      section.hidden = true;
      track.replaceChildren();
    }
    function show(item, sourceIndex) {
      hide();
      project = item;
      index = Number.isInteger(sourceIndex) && item.images[sourceIndex] ? sourceIndex : 0;
      track.replaceChildren(...item.images.map((_, i) => slideAt(i)));
      section.hidden = false;
      loadSource(index);
      localize();
      align(index);
      observer.observe(track);
    }
    i18n.subscribe(localize);
    return {
      show,
      hide,
      navigate,
      selected,
      get index() {
        return index;
      },
    };
  }
  window.createCaseViewer = create;
})();

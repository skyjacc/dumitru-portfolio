/* Route ownership, desk controls and handoff between the studio and its work. */
(() => {
  const I = window.portfolioI18n;
  const COPY = {
    en: {
      work: 'Work',
      about: 'About',
      index: 'Selected work',
      hint: 'Drag to explore · Scroll to zoom',
      back: 'Back to the studio',
      process: 'Process',
    },
    ro: {
      work: 'Lucrări',
      about: 'Despre',
      index: 'Lucrări selectate',
      hint: 'Trage pentru a explora · Scroll pentru zoom',
      back: 'Înapoi în studio',
      process: 'Proces',
    },
    ru: {
      work: 'Работы',
      about: 'Обо мне',
      index: 'Работы',
      hint: 'Перетаскивайте пространство · Колесо меняет масштаб',
      back: 'Назад в студию',
      process: 'Процесс',
    },
  };
  COPY.en.touchHint = 'Drag to explore · Pinch to zoom';
  COPY.ro.touchHint = 'Trage pentru a explora · Zoom cu două degete';
  COPY.ru.touchHint = 'Перетаскивайте пространство · Масштаб двумя пальцами';
  const coarsePointer = matchMedia('(pointer: coarse)');
  const copy = () => COPY[I.locale] || COPY.en;
  const routePath = () => location.pathname.replace(/^\/(?:ro|ru)(?=\/|$)/, '') || '/';
  const legacyView = () => routePath() === '/' && new URLSearchParams(location.search).get('view');
  const onWorkRoute = () => /^\/(work|stories)(?:\/|$)/.test(routePath()) || legacyView() === 'work';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('section');
  root.id = 'studio-home';
  root.setAttribute('role', 'main');
  root.setAttribute('aria-labelledby', 'studio-title');
  const deskObjects = [
    { name: 'notebook', label: 'process', key: 'process', group: 0 },
    { name: 'phone', group: 0 },
    { name: 'airpods', group: 1 },
    { name: 'laptop', label: 'work', group: 0 },
    { name: 'pack', group: 1 },
    { name: 'pen', group: 1 },
    { name: 'lighter', group: 2 },
    { name: 'receipt', group: 2 },
    { name: 'scissors', group: 2 },
  ];
  const media = window.__portfolioEntryRecovery.desk;
  const deskObject = ({ name, label, key, group }) => {
    const tag = label ? 'button' : 'div';
    const laptop = name === 'laptop',
      phone = name === 'phone';
    const [canvasWidth, canvasHeight, x, y, width, height] = media[name].crop;
    const percent = (value) => (value * 100).toFixed(5) + '%';
    const crop = [
      '--paper-ratio:' + width + '/' + height,
      '--paper-width:' + percent(canvasWidth / width),
      '--paper-height:' + percent(canvasHeight / height),
      '--paper-left:' + percent(-x / width),
      '--paper-top:' + percent(-y / height),
    ].join(';');
    const action = laptop ? ' id="enter-work"' : key ? ' data-desk-open="' + key + '"' : '';
    const semantics = label ? ' type="button"' : phone ? '' : ' aria-hidden="true"';
    // The trigger is a sibling of the phone's internal navigation. Buttons must never nest.
    const trigger = phone
      ? '<button type="button" class="phone-trigger" data-desk-open="despre" aria-controls="studio-about"><span class="desk-label" data-entry-copy="about"></span></button>'
      : '';
    let hint = '';
    if (laptop)
      hint =
        '<span class="desk-label desk-work-hint" aria-hidden="true"><span class="desk-work-prompt" data-entry-copy="work"></span><img class="desk-work-arrow" data-arrow-src="/hero/desk/work-arrow.webp" width="512" height="341" alt="" draggable="false"></span>';
    else if (label)
      hint =
        '<span class="desk-label"><span data-entry-copy="' +
        label +
        '"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M3 3h10v10"/></svg></span>';
    const object = `<${tag}${action}${semantics} class="desk-object desk-${name}" data-desk-object="${name}" style="--reveal-delay:${group * 44}ms">
      <span class="desk-cutout" style="${crop}">
        <img width="1254" height="1254" alt="" draggable="false" decoding="async">
        ${laptop ? '<span class="laptop-screen" aria-hidden="true"></span>' : ''}
      </span>
      ${trigger}${hint}
    </${tag}>`;
    // Keep an unscaled, responsive slot on the desk while its phone is full size.
    return phone
      ? `<div class="desk-phone-slot" style="--paper-ratio:${width}/${height}">${object}</div>`
      : object;
  };
  root.inert = true;
  root.dataset.paperReveal = 'pending';
  root.innerHTML = `<div class="studio-field">${deskObjects.map(deskObject).join('')}</div>
 <div class="studio-intro"><h1 id="studio-title"></h1></div>`;
  document.body.append(root);
  window.portfolioProcess?.mount(root);
  window.portfolioComposition?.mount(root);
  window.portfolioAbout?.mount(root);
  for (const img of root.querySelectorAll('.desk-cutout>img')) {
    const holder = img.parentElement;
    const paint = () => {
      if (!img.naturalWidth) {
        holder.dataset.failed = 'true';
        return;
      }
      delete holder.dataset.failed;
      holder.dataset.decoded = 'true';
      if (img.closest('.desk-phone')) {
        img.closest('.desk-phone').style.setProperty('--phone-art', 'url("' + img.currentSrc + '")');
      }
    };
    img.addEventListener('load', paint);
    img.addEventListener('error', paint);
  }
  // An inbound project link can stay in the gallery for the entire visit.
  // Wait for the first desk scene before requesting its nine cutouts.
  let deskLoaded = false;
  function loadDesk(section) {
    if (section === 'home') {
      for (const img of walker.querySelectorAll('img[data-walker-src]')) {
        img.src = img.dataset.walkerSrc;
        delete img.dataset.walkerSrc;
      }
    }
    const focused = section === 'about';
    if (deskLoaded) {
      if (focused) {
        const phone = root.querySelector('.desk-phone .desk-cutout>img');
        phone.fetchPriority = 'high';
        phone.sizes = media.phone.focusSizes;
      }
      return;
    }
    deskLoaded = true;
    const hero = focused ? 'phone' : 'laptop';
    for (const img of root.querySelectorAll('.desk-cutout>img')) {
      const name = img.closest('[data-desk-object]').dataset.deskObject;
      const asset = media[name];
      if (name === hero) img.fetchPriority = 'high';
      else if (focused) img.fetchPriority = 'low';
      img.sizes = name === 'phone' && focused ? asset.focusSizes : asset.sizes;
      img.srcset = asset.srcset;
      img.src = asset.src;
    }
    const arrow = root.querySelector('.desk-work-arrow');
    arrow.src = arrow.dataset.arrowSrc;
  }
  const overview = document.createElement('div');
  overview.id = 'work-overview';
  overview.innerHTML = '<span data-entry-copy="index"></span><p data-entry-copy="hint"></p>';
  document.querySelector('.work-space')?.append(overview);
  let mode = 'home',
    origin = 'work',
    booted = false,
    pending = false,
    generation = 0,
    queuedIntent = null;
  let processOpener = null,
    phoneOpener = null,
    phoneView = 'profile';
  const composition = () => window.portfolioComposition;
  const gallery = window.portfolioGallery;
  const laptopButton = root.querySelector('#enter-work');
  const walker = document.getElementById('loader-walker');
  const galleryRoot = document.getElementById('portfolio-root');
  const selectPhoneView = (view) => {
    phoneView = view === 'contact' ? 'contact' : 'profile';
    document.body.dataset.phoneView = phoneView;
    if (mode === 'about')
      root.setAttribute('aria-label', I.t(phoneView === 'contact' ? 'ui.contact' : 'ui.about'));
  };
  const publish = (name, detail = {}) => dispatchEvent(new CustomEvent('portfolio:' + name, { detail }));
  const routeScene = () => {
    const key = routePath().match(/^\/(?:work|stories)\/([^/]+)\/?$/)?.[1];
    const view = legacyView() || routePath().slice(1);
    if (key === 'despre' || view === 'about' || view === 'contact')
      return { section: 'about', phoneView: view === 'contact' ? 'contact' : 'profile' };
    if (key === 'process' || view === 'process') return { section: 'process' };
    if (gallery.has(key)) return { section: 'detail', key, origin: 'work' };
    return { section: onWorkRoute() ? 'work' : 'home' };
  };
  const normalize = (scene) => {
    if (!scene || !['home', 'work', 'detail', 'about', 'process'].includes(scene.section))
      return routeScene();
    if (scene.section === 'detail' && !gallery.has(scene.key)) return { section: 'work' };
    return scene;
  };
  function pageKey(scene) {
    if (scene.section === 'detail') return scene.key;
    if (scene.section === 'about' && scene.phoneView === 'contact') return 'contact';
    return scene.section;
  }
  const sceneURL = (scene) => I.url(pageKey(scene));
  const initialScene = normalize(history.state?.portfolioScene || routeScene());
  // Only count committed route changes. Panning and slides belong to one page.
  let lastAnalyticsRoute;
  function trackScene(scene, landing = false) {
    const url = new URL(sceneURL(scene), location.origin);
    const route = url.pathname;
    if (route === lastAnalyticsRoute) return;
    lastAnalyticsRoute = route;
    if (landing) {
      const incoming = new URLSearchParams(location.search);
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
        if (incoming.has(key)) url.searchParams.set(key, incoming.get(key));
      }
    }
    // Capture the URL now: queued views can be delivered after another navigation.
    window.va ||= function () {
      (window.vaq ||= []).push(arguments);
    };
    window.va('beforeSend', (event) => (event.type === 'pageview' ? { ...event, url: url.href } : event));
    window.va('pageview', { route });
  }
  let historyDepth = Number(history.state?.portfolioDepth) || 0;
  let activeScene = initialScene;
  let returning = false;
  const sameScene = (a, b) =>
    a.section === b.section && a.key === b.key && (a.section !== 'about' || a.phoneView === b.phoneView);
  const replaceScene = (scene) => {
    activeScene = scene;
    I.syncPage(pageKey(scene));
    history.replaceState(
      { ...history.state, portfolioDepth: historyDepth, portfolioScene: scene },
      '',
      sceneURL(scene)
    );
  };
  function rememberScene() {
    if (!booted || pending || returning || mode !== activeScene.section) return;
    if (mode !== 'work' && mode !== 'detail') return;
    replaceScene({ ...activeScene, ...gallery.snapshot() });
  }
  function recordScene(scene) {
    if (sameScene(activeScene, scene)) return;
    rememberScene();
    const fromPhone = activeScene.section === 'about' && scene.section === 'about';
    activeScene = scene;
    I.syncPage(pageKey(scene));
    history.pushState(
      { portfolioDepth: ++historyDepth, portfolioScene: scene, fromPhone },
      '',
      sceneURL(scene)
    );
    trackScene(scene);
  }
  trackScene(initialScene, true);
  let intro = window.portfolioIntro;
  if (!intro?.preview) replaceScene(initialScene);
  I.subscribe(() => {
    replaceScene(activeScene);
    trackScene(activeScene);
  });
  addEventListener('portfolio:camerarest', rememberScene);
  addEventListener('portfolio:materialchange', rememberScene);
  addEventListener('portfolio:phoneview', (event) => {
    selectPhoneView(event.detail?.view);
    // A footer tap can reverse a tab change before the header transition
    // settles. Keep the URL in step with the live panel in that case too.
    if (mode === 'about' && activeScene.section === 'about' && !returning)
      recordScene({ section: 'about', phoneView });
  });
  const syncWorkHint = () => {
    overview.querySelector('[data-entry-copy="hint"]').textContent =
      copy()[coarsePointer.matches ? 'touchHint' : 'hint'];
  };
  const introductions = {
    en: '<span>Hey, I’m <strong>Dumitru.</strong></span> <span>I turn <em>ideas</em> into websites.</span>',
    ro: '<span>Salut, sunt <strong>Dumitru.</strong></span> <span>Transform <em>ideile</em> în site-uri.</span>',
    ru: '<span>Привет, я <strong>Dumitru.</strong></span> <span>Превращаю <em>идеи</em> в сайты.</span>',
  };
  const syncCopy = () => {
    document
      .querySelectorAll('[data-entry-copy]')
      .forEach((el) => (el.textContent = copy()[el.dataset.entryCopy]));
    syncWorkHint();
    laptopButton.setAttribute('aria-label', copy().work);
    root.querySelector('#studio-title').innerHTML = introductions[I.locale] || introductions.en;
    if (mode === 'about')
      root.setAttribute('aria-label', I.t(phoneView === 'contact' ? 'ui.contact' : 'ui.about'));
  };
  coarsePointer.addEventListener('change', syncWorkHint);
  I.subscribe(syncCopy);
  syncCopy();
  const needsGallery = (scene) => ['work', 'detail'].includes(scene.section);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const setMode = (next) => {
    mode = next;
    document.body.dataset.entry = next;
    const studio = !needsGallery({ section: next });
    root.inert = !studio;
    root.setAttribute('aria-hidden', String(!studio));
    galleryRoot.inert = studio;
    root.querySelector('.studio-field').inert = next === 'process';
    root
      .querySelectorAll('button.desk-object,.phone-trigger')
      .forEach((button) => (button.inert = next !== 'home'));
    root.querySelector('.studio-intro').inert = next !== 'home';
    if (next === 'about') {
      root.removeAttribute('aria-labelledby');
      root.setAttribute('aria-label', I.t(phoneView === 'contact' ? 'ui.contact' : 'ui.about'));
    } else {
      root.removeAttribute('aria-label');
      root.setAttribute('aria-labelledby', next === 'process' ? 'studio-process-title' : 'studio-title');
    }
    if (studio) delete root.dataset.exit;
    publish('entrystate', { mode });
  };
  function settle(token) {
    if (token !== generation) return;
    pending = false;
    returning = false;
    delete document.body.dataset.entryTarget;
    if (mode === 'home') composition().setEnabled(true);
    publish('entrysettled', { mode });
    rememberScene();
    const queued = queuedIntent;
    queuedIntent = null;
    if (queued)
      queueMicrotask(() => {
        if (token === generation) open(queued);
      });
  }
  const motionDuration = (ms) => (reduced() || document.hidden ? 0 : ms);
  async function changeScene(scene, { initial = false, historyMove = false } = {}) {
    const from = mode,
      next = scene.section;
    const samePhone = next === 'about' && from === 'about' && window.portfolioAbout.getState().visible;
    const fromGallery = needsGallery({ section: from });
    const token = ++generation;
    pending = true;
    composition().setEnabled(false);
    document.body.dataset.entryTarget = next;
    if (next === 'about') selectPhoneView(scene.phoneView);
    publish('entryintent', { target: next });
    const duration = (ms) => (initial ? 0 : motionDuration(ms));
    if (next !== 'process') window.portfolioProcess.hide();
    if (from === 'about' && !samePhone) {
      window.portfolioAbout.hide();
    }
    if (needsGallery(scene)) {
      if (next === 'detail' && !fromGallery) origin = scene.origin || 'work';
      if (next === 'work') origin = 'work';
      if (!fromGallery) {
        root.inert = true;
        root.dataset.exit = 'work';
        document.body.dataset.entry = 'leaving';
      }
      galleryRoot.inert = false;
      const flight = fromGallery ? null : composition().scatter({ duration: duration(510) });
      await Promise.all([flight, gallery.show(scene, { initial, historyMove })]);
      if (token !== generation) return;
      setMode(next);
    } else {
      loadDesk(next);
      gallery.hide();
      if (next === 'home') {
        setMode('home');
        if (!initial) await composition().restore({ duration: duration(from === 'about' ? 350 : 390) });
      } else if (next === 'process') {
        setMode('process');
        const flight = composition().scatter({ duration: fromGallery ? 0 : duration(460) });
        if (!fromGallery && duration(215)) await pause(215);
        if (token !== generation) return;
        window.portfolioProcess.show({ onBack: back, initial });
        await flight;
      } else {
        if (samePhone) {
          await window.portfolioAbout.setView(phoneView);
        } else {
          setMode('about');
          const travel = duration(420);
          window.portfolioAbout.prepare(phoneView);
          const landed = await composition().focusPhone({ duration: travel });
          if (!landed || token !== generation) return;
          window.portfolioAbout.show({ view: phoneView, onBack: back, initial, animate: !!travel });
        }
      }
    }
    if (token !== generation) return;
    settle(token);
    if (initial) return;
    const focus = (el) => el?.focus({ preventScroll: true });
    if (next === 'home') {
      const opener = from === 'about' ? phoneOpener : from === 'process' ? processOpener : laptopButton;
      focus(opener?.isConnected && !opener.closest('[inert],[hidden]') ? opener : laptopButton);
    } else if (next === 'process') focus(document.getElementById('studio-back'));
    else if (next === 'work' && from !== 'detail') focus(galleryRoot.querySelector('h1'));
    else if (next === 'detail' && historyMove) focus(galleryRoot.querySelector('.case-caption h1'));
  }
  addEventListener('popstate', (event) => {
    historyDepth = event.state?.portfolioDepth || 0;
    const scene = normalize(event.state?.portfolioScene);
    document.getElementById('text-view')?.close();
    activeScene = scene;
    I.restoreLocale(location.pathname.match(/^\/(ro|ru)(?:\/|$)/)?.[1] || 'en');
    I.syncPage(pageKey(scene));
    if (!booted) {
      intro?.dispose();
      boot('history', scene);
      return;
    }
    queuedIntent = null;
    trackScene(scene);
    void changeScene(scene, { historyMove: true });
  });
  function go(scene) {
    recordScene(scene);
    return changeScene(scene);
  }
  function showHome() {
    if (!booted) return;
    queuedIntent = null;
    if (mode === 'home' && !pending) {
      laptopButton.focus({ preventScroll: true });
      return;
    }
    return go({ section: 'home' });
  }
  function back() {
    if (!booted || returning) return;
    queuedIntent = null;
    // The global arrow leaves the phone. Going one browser entry back
    // from an inner tab would open the tab we just dismissed.
    if (mode === 'about' && activeScene.section === 'about' && history.state?.fromPhone) return showHome();
    if (pending) {
      ++generation;
      pending = false;
      const previous = history.state?.portfolioDepth > 0;
      if (previous) {
        returning = true;
        history.back();
        return;
      }
      return showHome();
    }
    if (mode === 'home') return;
    if (historyDepth > 0 && mode !== 'work' && !(mode === 'about' && phoneView === 'contact')) {
      returning = true;
      history.back();
      return;
    }
    if (mode === 'detail') return go({ section: origin === 'home' ? 'home' : 'work' });
    return showHome();
  }
  function enterWork() {
    if (mode === 'detail' && !pending) return back();
    return open('work');
  }
  function open(key, opener) {
    if (!booted) return;
    const phone = key === 'despre' || key === 'contact';
    const view = key === 'contact' ? 'contact' : 'profile';
    const next = phone ? 'about' : key === 'work' ? 'work' : key === 'process' ? 'process' : 'detail';
    if (next === 'detail' && !gallery.has(key)) return;
    if (returning || pending) {
      if (
        !returning &&
        document.body.dataset.entryTarget === next &&
        next !== 'detail' &&
        (!phone || phoneView === view)
      )
        return back();
      queuedIntent = key;
      return;
    }
    if (next === mode && !phone && next !== 'detail') return showHome();
    if (phone) {
      if (mode === 'about' && phoneView === view) return showHome();
      phoneOpener = opener || document.getElementById(view === 'contact' ? 'nav-contact' : 'about-control');
      return go({ section: 'about', phoneView: view });
    }
    if (next === 'process') processOpener = opener || document.getElementById('process-control');
    if (next === 'detail') {
      if (mode === 'detail' && activeScene.key === key) return;
      return go({ section: 'detail', key, origin: mode === 'home' ? 'home' : 'work' });
    }
    return go({ section: next });
  }
  window.portfolioEntry = Object.freeze({
    get mode() {
      return mode;
    },
    get ready() {
      return booted;
    },
    get pending() {
      return pending || returning;
    },
    enterWork,
    open,
    showHome,
    back,
    closeProcess: back,
    closeAbout: back,
  });
  addEventListener('portfolio:navigate', ({ detail }) => {
    if (detail?.action === 'return') back();
    else if (detail?.action === 'overview') {
      if (mode === 'work') gallery.reset();
      else enterWork();
    } else if (detail?.key === 'home') showHome();
    else if (detail?.key) open(detail.key);
  });
  let laptopPointerStart = true;
  // WebKit can move a touch-generated click onto a nearby button. Respect the
  // original pointer target so a tap in the transparent margin stays on Home.
  root.addEventListener(
    'pointerdown',
    (event) => {
      laptopPointerStart = laptopButton.contains(event.target);
    },
    { capture: true, passive: true }
  );
  laptopButton.onclick = (event) => {
    if (event.detail > 0 && !laptopPointerStart) {
      event.preventDefault();
      return;
    }
    enterWork();
  };
  root
    .querySelectorAll('[data-desk-open]')
    .forEach((button) => (button.onclick = () => open(button.dataset.deskOpen, button)));
  // About is a scene within the desk, not a modal. Only a complete blank-space
  // tap dismisses it: phone gestures, controls and drags keep their own behavior.
  let aboutBlankPress = null,
    aboutDismissedClick = null;
  const blankOutsidePhone = (target, x, y) => {
    if (
      !(target instanceof Element) ||
      target.closest(
        '#portfolio-ui,dialog[open],.desk-phone,button,a,input,textarea,select,[role="button"],[role="menu"],#work-companion'
      )
    )
      return false;
    const phone = root.querySelector('.desk-phone'),
      r = phone?.getBoundingClientRect();
    return !!r && (x < r.left || x > r.right || y < r.top || y > r.bottom);
  };
  document.addEventListener(
    'pointerdown',
    (event) => {
      aboutBlankPress = null;
      if (
        mode !== 'about' ||
        pending ||
        !event.isPrimary ||
        event.button !== 0 ||
        !blankOutsidePhone(event.target, event.clientX, event.clientY)
      )
        return;
      aboutBlankPress = { id: event.pointerId, x: event.clientX, y: event.clientY, generation };
    },
    { capture: true, passive: true }
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      if (
        aboutBlankPress?.id === event.pointerId &&
        Math.hypot(event.clientX - aboutBlankPress.x, event.clientY - aboutBlankPress.y) > 8
      )
        aboutBlankPress = null;
    },
    { capture: true, passive: true }
  );
  document.addEventListener(
    'pointercancel',
    () => {
      aboutBlankPress = null;
    },
    { capture: true, passive: true }
  );
  document.addEventListener(
    'pointerup',
    (event) => {
      const press = aboutBlankPress;
      aboutBlankPress = null;
      if (
        !press ||
        event.pointerId !== press.id ||
        press.generation !== generation ||
        mode !== 'about' ||
        pending ||
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8 ||
        !blankOutsidePhone(event.target, event.clientX, event.clientY)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      aboutDismissedClick = { x: event.clientX, y: event.clientY, time: performance.now() };
      back();
    },
    { capture: true }
  );
  document.addEventListener(
    'click',
    (event) => {
      if (
        !aboutDismissedClick ||
        event.detail === 0 ||
        performance.now() - aboutDismissedClick.time > 700 ||
        Math.hypot(event.clientX - aboutDismissedClick.x, event.clientY - aboutDismissedClick.y) > 20
      )
        return;
      aboutDismissedClick = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true }
  );
  addEventListener('blur', () => {
    aboutBlankPress = null;
  });
  document.addEventListener('keydown', (event) => {
    if (
      !booted ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target.closest?.(
        'input,textarea,select,video,dialog[open],[contenteditable=true],[role=menu],[role=listbox],[role=slider],#work-companion'
      )
    )
      return;
    if (event.key === 'Home' && !event.shiftKey) {
      event.preventDefault();
      showHome();
    } else if (event.key === 'Escape') {
      if (
        mode === 'about' &&
        !pending &&
        ['photo', 'contact'].includes(window.portfolioAbout.getState().view)
      )
        return;
      if (mode === 'home' && !pending) return;
      event.preventDefault();
      if (!event.repeat) back();
    }
  });
  const touchCharacter = matchMedia('(pointer:coarse)').matches;
  const walkerCopy = () => {
    if (!walker) return;
    walker.dataset.locale = I.locale;
    const words =
      {
        en: { loading: 'Loading', scroll: touchCharacter ? 'Swipe' : 'Scroll', controls: 'use wasd' },
        ro: {
          loading: 'Se încarcă',
          scroll: touchCharacter ? 'Glisează' : 'Derulează',
          controls: 'folosește WASD',
        },
        ru: {
          loading: 'Загрузка',
          scroll: touchCharacter ? 'Смахните' : 'Прокрутите',
          controls: 'клавиши WASD',
        },
      }[I.locale] || {};
    walker
      .querySelectorAll('[data-walker-copy]')
      .forEach((el) => (el.textContent = words[el.dataset.walkerCopy] || ''));
  };
  I.subscribe(walkerCopy);
  walkerCopy();
  let hintTimer = 0,
    hintDismissed = false;
  const dismissWalkerHint = () => {
    hintDismissed = true;
    clearTimeout(hintTimer);
    if (walker) walker.dataset.hint = 'false';
  };
  addEventListener('portfolio:characterparked', () => {
    if (hintDismissed) return;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      if (!hintDismissed && document.body.dataset.entry === 'home' && walker) walker.dataset.hint = 'true';
    }, 2000);
  });
  addEventListener('portfolio:characteractive', dismissWalkerHint);
  root.addEventListener('wheel', dismissWalkerHint, { passive: true });
  root.addEventListener('touchmove', dismissWalkerHint, { passive: true });
  addEventListener('portfolio:entrystate', (e) => {
    if (e.detail.mode !== 'home') dismissWalkerHint();
  });
  function revealDesk() {
    if (root.dataset.paperReveal !== 'pending') return;
    const settleDesk = () => {
      root.dataset.paperReveal = 'done';
      publish('deskready');
    };
    if (initialScene.section !== 'home' || reduced()) return settleDesk();
    root.dataset.paperReveal = 'running';
    setTimeout(settleDesk, 410);
  }
  // Optional artwork and character code cannot hold back links or screen controls.
  let decoration;
  function decorate() {
    if (decoration || mode !== 'home') return;
    decoration = Promise.allSettled([
      import('/character-runtime.js').then(() => window.portfolioCharacter?.start({ x: 0, direction: 1 })),
      import('/loader-scene.js'),
      import('/studio-clicks.js'),
    ]);
  }
  addEventListener('portfolio:entrysettled', decorate);
  function boot(reason = 'direct', scene = initialScene) {
    if (booted) return;
    document.getElementById('studio-loader')?.remove();
    booted = true;
    if (intro?.preview) replaceScene(scene);
    intro = null;
    window.portfolioLoader = Object.freeze({
      getState: () => ({ ready: true, phase: 'complete', finishReason: reason, nativeReady: gallery.ready }),
    });
    revealDesk();
    void changeScene(scene, { initial: true });
    publish('loaderhandoff', { reason });
  }
  if (
    gallery &&
    window.portfolioI18n &&
    document.getElementById('portfolio-ui') &&
    composition() &&
    window.portfolioProcess &&
    window.portfolioAbout
  ) {
    const recovered = window.__portfolioEntryRecovery.active;
    window.__portfolioEntryRecovery.complete();
    if (intro && initialScene.section === 'home' && !recovered) {
      loadDesk('home');
      const images = ['laptop', 'notebook', 'phone']
        .map((name) => root.querySelector('.desk-' + name + ' .desk-cutout > img'))
        .filter(Boolean);
      intro.ready(boot, images);
    } else {
      intro?.dispose();
      boot();
    }
  } else window.__portfolioEntryRecovery.show('incomplete');
})();

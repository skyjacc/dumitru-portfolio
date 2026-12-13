/* Embedded by adapt-entry-shell.cjs: must work even when entry-flow.js never runs. */
(() => {
  const projects = __ENTRY_PROJECTS__,
    copy = {
      en: {
        title: 'The studio could not finish loading.',
        body: 'Try again, explore a project directly, or get in touch.',
        retry: 'Try again',
        contact: 'Email Dumitru',
        work: 'Selected work',
      },
      ro: {
        title: 'Studioul nu s-a putut încărca.',
        body: 'Încearcă din nou, deschide un proiect direct sau scrie-mi.',
        retry: 'Încearcă din nou',
        contact: 'Scrie-i lui Dumitru',
        work: 'Lucrări selectate',
      },
      ru: {
        title: 'Не удалось загрузить студию.',
        body: 'Попробуйте ещё раз, откройте проект напрямую или напишите мне.',
        retry: 'Попробовать снова',
        contact: 'Написать Dumitru',
        work: 'Работы',
      },
    };
  let timer,
    complete = false,
    active = false;
  const cleanup = () => {
    complete = true;
    clearTimeout(timer);
    if (!active) return;
    active = false;
    const article = document.querySelector('body > #reading');
    const dialog = document.getElementById('text-view');
    if (article && dialog) {
      article.removeAttribute('role');
      dialog.append(article);
    }
    document.getElementById('entry-recovery')?.remove();
    delete document.documentElement.dataset.entryRecovery;
    removeEventListener('keydown', recoveryKeys, true);
  };
  // Tab and Enter keep their default browser behavior during recovery.
  function recoveryKeys(event) {
    if (active) event.stopImmediatePropagation();
  }
  // A core script can fail before or after the parser reaches the article.
  // Keep the requested page readable, including its language and project links.
  function revealPage() {
    const article = document.querySelector('#text-view > #reading');
    const notice = document.getElementById('entry-recovery');
    if (!active || !article || !notice) return;
    notice.setAttribute('role', 'region');
    notice.querySelector('nav').hidden = true;
    article.setAttribute('role', 'main');
    notice.after(article);
  }
  function show(reason) {
    if (complete || window.portfolioEntry?.ready) return;
    if (active) return;
    active = true;
    clearTimeout(timer);
    document.documentElement.dataset.entryRecovery = 'true';
    window.portfolioIntro?.dispose();
    window.portfolioLoaderScene?.stop();
    const lang = window.portfolioI18n?.locale || document.documentElement.lang;
    const text = copy[lang] || copy.en,
      section = document.createElement('section');
    section.id = 'entry-recovery';
    section.setAttribute('data-nosnippet', '');
    section.className = 'static-portfolio';
    section.setAttribute('role', 'main');
    section.setAttribute('aria-labelledby', 'entry-recovery-title');
    section.dataset.reason = reason;
    const title = document.createElement('p');
    title.id = 'entry-recovery-title';
    title.textContent = text.title;
    const description = document.createElement('p');
    description.textContent = text.body;
    const actions = document.createElement('div'),
      retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = text.retry;
    retry.onclick = () => location.reload();
    const contact = document.createElement('a');
    contact.href = 'mailto:andrusciac.dumitru@gmail.com';
    contact.textContent = text.contact;
    actions.append(retry, contact);
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', text.work);
    for (const project of projects) {
      const link = document.createElement('a');
      link.href = project.url;
      link.textContent = project.name + ' ↗';
      nav.append(link);
    }
    section.append(title, description, actions, nav);
    document.body.append(section);
    revealPage();
    addEventListener('keydown', recoveryKeys, true);
    retry.focus({ preventScroll: true });
  }
  addEventListener('portfolio:loaderhandoff', cleanup, { once: true });
  addEventListener(
    'error',
    (event) => {
      const path = event.target?.src || event.filename || '';
      if (
        /\/(entry-flow|portfolio-i18n|portfolio-ui|studio-composition|studio-process|studio-about|work-camera|case-viewer|work-gallery)\.js(?:[?#]|$)/.test(
          path
        )
      )
        show('script-error');
    },
    true
  );
  timer = setTimeout(() => show('watchdog'), 8000);
  window.__portfolioEntryRecovery = {
    show,
    revealPage,
    desk: __ENTRY_DESK__,
    projectLinks: () => projects.map(({ name, url }) => ({ name, url })),
    // Compiled into the entry document so navigation never waits for a second catalogue request.
    gallery: () =>
      projects.map(({ key, name, images, url, sizes, posters }) => ({
        key,
        name,
        images,
        sizes,
        posters,
        externalUrl: url,
        portfolioCase: true,
      })),
    complete: cleanup,
    get active() {
      return active;
    },
  };
})();

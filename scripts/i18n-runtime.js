/* Built with locales.json by adapt-i18n.cjs. No camera or navigation mutation. */
(() => {
  const dictionaries = /* DICTIONARIES */ {};
  const supported = ['en', 'ro', 'ru'],
    listeners = new Set();
  const book = /* PAGE_COPY */ {};
  const createPageModel = /* MODEL */ null;
  const pages = createPageModel(book, window.__portfolioEntryRecovery.gallery(), dictionaries);
  let locale = document.documentElement.lang;
  let activePage = document.body.dataset.page;
  let request = 0;
  const url = (key, lang = locale) => pages.route(key, lang);
  const t = (key) => dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
  const project = (p) => {
    for (const key of ['name', 'type', 'description', 'materialLabels']) {
      const original = p[key];
      Object.defineProperty(p, key, {
        enumerable: true,
        configurable: true,
        get: () => t('project.' + p.key)?.[key] ?? original,
      });
    }
    return p;
  };
  // Update head and article together only when the URL represents a different page.
  // Panning the desk, zooming and changing an image leave the document alone.
  function syncPage(id) {
    if (activePage === id && document.documentElement.lang === locale) return;
    const page = pages.page(id, locale);
    activePage = id;
    document.body.dataset.page = id;
    document.documentElement.lang = locale;
    document.title = page.title;
    for (const { name, property, content } of page.metas) {
      const match = name ? 'name="' + name + '"' : 'property="' + property + '"';
      document.head.querySelector('meta[' + match + ']').content = content;
    }
    for (const { rel, hreflang, href } of page.links) {
      const match = hreflang ? '[hreflang="' + hreflang + '"]' : '';
      document.head.querySelector('link[rel="' + rel + '"]' + match).href = href;
    }
    document.getElementById('page-schema').textContent = JSON.stringify(page.schema);
    document.getElementById('reading').innerHTML = page.article();
    document.querySelector('#text-view button').textContent = book[locale].close;
    document.querySelectorAll('[data-route]').forEach((a) => {
      a.href = url(a.dataset.route);
    });
  }
  const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  async function setLocale(next) {
    next = supported.includes(next) ? next : 'en';
    const current = ++request;
    if (next === locale) return;
    if (document.fonts)
      await Promise.all(
        [400, 650].map((weight) =>
          document.fonts
            .load(
              `${weight} 20px PersonalManrope`,
              next === 'ru' ? 'Сайты проекты помощь' : 'Web design România'
            )
            .catch(() => [])
        )
      );
    if (current !== request) return;
    try {
      localStorage.setItem('portfolio.locale', next);
    } catch {}
    restoreLocale(next);
  }
  function restoreLocale(next) {
    ++request;
    if (!supported.includes(next) || locale === next) return;
    locale = next;
    syncPage(activePage);
    for (const fn of listeners) fn();
    window.dispatchEvent(new CustomEvent('portfolio:locale', { detail: { locale } }));
  }
  window.portfolioI18n = {
    get locale() {
      return locale;
    },
    t,
    project,
    subscribe,
    get copy() {
      return book[locale];
    },
    url,
    setLocale,
    cover: pages.cover,
    restoreLocale,
    syncPage,
    supported,
  };
})();

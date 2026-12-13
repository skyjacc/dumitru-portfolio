/**
 * Single route, content and metadata model for static generation and client navigation.
 * adapt-i18n.cjs bundles this function. Keep it independent of the DOM and Node.
 */
function createPageModel(book, projects, dictionaries) {
  const origin = 'https://kisho.work';
  const email = 'andrusciac.dumitru@gmail.com';
  const instagram = 'https://www.instagram.com/_obllako_/';
  const languages = { en: 'English', ro: 'Română', ru: 'Русский' };
  const sections = ['home', 'work', 'process', 'about', 'contact'];
  const cases = new Map(projects.map((project) => [project.key, project]));
  const keys = [...sections, ...cases.keys()];
  const langs = Object.keys(languages);
  const esc = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  function route(id, lang) {
    if (!keys.includes(id) || !langs.includes(lang)) throw Error('Unknown page: ' + lang + '/' + id);
    const prefix = lang === 'en' ? '' : '/' + lang;
    if (id === 'home') return prefix || '/';
    return prefix + (cases.has(id) ? '/work/' : '/') + id;
  }
  // Match .case-slide padding. Enlarging an image always opens the original.
  function cover(project) {
    return {
      sizes: '(max-height: 520px) calc(100vw - 152px), (max-width: 680px) calc(100vw - 80px), 68vw',
      srcset:
        '/assets/previews/' +
        project.key +
        '.webp 640w, ' +
        project.images[0] +
        ' ' +
        project.sizes[0][0] +
        'w',
    };
  }
  function page(id, lang) {
    const path = route(id, lang);
    const copy = book[lang];
    const strings = dictionaries[lang];
    const project = cases.get(id);
    const data = copy.pages[id];
    const url = origin + path;
    const label = (key) => cases.get(key)?.name || strings['ui.' + key];
    const trail = id === 'home' ? ['home'] : project ? ['home', 'work', id] : ['home', id];
    const image = origin + '/assets/social/' + (project?.key || 'desk') + '.jpg';
    const alt = project ? data.alt[0] : copy.heroAlt;
    const images = project ? project.images.map((src, i) => project.posters[i] || src) : [];
    const links = [
      { rel: 'canonical', href: url },
      ...[...langs, 'x-default'].map((l) => ({
        rel: 'alternate',
        hreflang: l,
        href: origin + route(id, l === 'x-default' ? 'en' : l),
      })),
    ];
    const tags = {
      description: data.description,
      'og:site_name': 'Dumitru',
      'og:type': 'website',
      'og:locale': { en: 'en_US', ro: 'ro_RO', ru: 'ru_RU' }[lang],
      'og:url': url,
      'og:title': data.title,
      'og:description': data.description,
      'og:image': image,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:type': 'image/jpeg',
      'og:image:alt': alt,
      'twitter:card': 'summary_large_image',
      'twitter:title': data.title,
      'twitter:description': data.description,
      'twitter:image': image,
      'twitter:image:alt': alt,
    };
    const metas = Object.entries(tags).map(([name, content]) => ({
      [name.startsWith('og:') ? 'property' : 'name']: name,
      content,
    }));
    const person = { '@id': origin + '/#dumitru' };
    const website = { '@id': origin + '/#website' };
    const webPage = {
      '@type': { about: 'ProfilePage', work: 'CollectionPage', contact: 'ContactPage' }[id] || 'WebPage',
      '@id': url + '#page',
      url,
      name: data.title,
      description: data.description,
      isPartOf: website,
      inLanguage: lang,
      author: person,
      image,
    };
    const graph = [
      {
        '@type': 'Person',
        ...person,
        name: 'Dumitru',
        alternateName: '_obllako_',
        url: origin + '/about',
        image: origin + '/assets/about/instagram/avatar.jpg',
        sameAs: [instagram],
      },
      {
        '@type': 'WebSite',
        ...website,
        name: 'Dumitru',
        alternateName: 'kisho.work',
        url: origin + '/',
        publisher: person,
        inLanguage: langs,
      },
      webPage,
    ];
    if (id === 'about') webPage.mainEntity = person;
    if (id === 'work')
      webPage.mainEntity = {
        '@type': 'ItemList',
        itemListElement: projects.map(({ key, name }, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          url: origin + route(key, lang),
        })),
      };
    if (project)
      webPage.mainEntity = {
        '@type': 'CreativeWork',
        '@id': origin + route(id, 'en') + '#project',
        name: project.name,
        description: data.description,
        creator: person,
        url: project.externalUrl || project.url,
        image: images.map((src) => origin + src),
      };
    if (trail.length > 1) {
      webPage.breadcrumb = { '@id': url + '#breadcrumbs' };
      graph.push({
        '@type': 'BreadcrumbList',
        ...webPage.breadcrumb,
        itemListElement: trail.map((key, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: label(key),
          item: origin + route(key, lang),
        })),
      });
    }
    const schema = { '@context': 'https://schema.org', '@graph': graph };

    function article() {
      const current = (v) => (v ? ' aria-current="page"' : '');
      const link = (key, text = label(key)) =>
        '<a href="' + route(key, lang) + '"' + current(id === key) + '>' + esc(text) + '</a>';
      const nav = (name, content, cls) =>
        '<nav class="' + cls + '" aria-label="' + esc(name) + '">' + content + '</nav>';
      const navigation = nav(
        strings['ui.navigation'],
        sections.map((key) => link(key)).join(''),
        'reading-nav'
      );
      const language = nav(
        copy.language,
        langs
          .map(
            (l) =>
              '<a href="' +
              route(id, l) +
              '" lang="' +
              l +
              '" hreflang="' +
              l +
              '"' +
              current(l === lang) +
              '>' +
              languages[l] +
              '</a>'
          )
          .join(''),
        'reading-langs'
      );
      const crumbs =
        trail.length > 1
          ? nav(
              copy.trail,
              trail.map((key) => link(key)).join('<span aria-hidden="true">/</span>'),
              'reading-trail'
            )
          : '';
      const work = projects
        .filter(({ key }) => key !== id)
        .map(({ key, name }) => {
          const item = strings['project.' + key];
          return (
            '<a href="' +
            route(key, lang) +
            '"><strong>' +
            esc(name) +
            '</strong><span>' +
            esc(item.description) +
            '</span></a>'
          );
        })
        .join('');
      const gallery = project
        ? '<div class="reading-gallery">' +
          images
            .map((src, i) => {
              const [width, height] = project.sizes[i];
              return (
                '<figure><a href="' +
                esc(src) +
                '"><img loading="lazy" decoding="async" ' +
                (i === 0
                  ? 'srcset="' + esc(cover(project).srcset) + '" sizes="(max-width: 540px) 90vw, 320px" '
                  : '') +
                'src="' +
                esc(src) +
                '" width="' +
                width +
                '" height="' +
                height +
                '" alt="' +
                esc(data.alt[i]) +
                '"></a><figcaption>' +
                esc(strings['project.' + id].materialLabels[i]) +
                '</figcaption></figure>'
              );
            })
            .join('') +
          '</div>'
        : '';
      const steps =
        id !== 'process'
          ? ''
          : '<ol class="reading-steps">' +
            copy.process.steps
              .map(([title, body]) => '<li><h2>' + esc(title) + '</h2><p>' + esc(body) + '</p></li>')
              .join('') +
            '</ol>';
      const contact = '<a href="mailto:' + email + '">' + email + '</a>';
      const author = '<a href="' + instagram + '">Instagram · _obllako_</a>';
      const cta = project
        ? '<a class="reading-cta" href="' +
          esc(project.externalUrl || project.url) +
          '">' +
          esc(copy.visit) +
          ' · ' +
          esc(project.name) +
          '</a>'
        : '';
      return [
        '<header><b>Dumitru</b>' + language + '</header>',
        navigation,
        crumbs,
        '<h1 id="reading-heading">' + esc(data.heading) + '</h1>',
        project ? '<span class="reading-kind">' + esc(strings['project.' + id].type) + '</span>' : '',
        '<p class="reading-lead">' + esc(data.description) + '</p>',
        cta,
        project ? '<h2>' + esc(copy.details) + '</h2>' : '',
        ...data.paragraphs.map((text) => '<p>' + esc(text) + '</p>'),
        steps,
        gallery,
        id === 'contact' || id === 'about'
          ? '<div class="reading-contact">' + contact + author + '</div>'
          : '',
        '<h2 id="reading-projects">' + esc(project ? copy.more : copy.projects) + '</h2>',
        '<nav data-index-work aria-labelledby="reading-projects">' + work + '</nav>',
        id !== 'contact' ? '<footer>' + link('contact', copy.next) + '</footer>' : '',
      ]
        .filter(Boolean)
        .join('\n      ');
    }
    return { path, url, lang, id, images, title: data.title, links, metas, schema, article };
  }
  return { origin, keys, langs, route, page, esc, cover };
}
module.exports = { createPageModel };

# Dumitru · spatial portfolio

[Portfolio](https://kisho.work/) · [Interactive ASCII eye](https://kisho.work/?intro=eye) · [December review in Russian](docs/REVIEW-2026-12-13.ru.md)

The public site is static HTML, CSS and JavaScript. Run it from a checkout with Python 3.10+.

```sh
python scripts/serve.py
```

Open [the studio](http://127.0.0.1:8943/). Move the pointer or a finger over the eye. On the desk, the laptop opens Work, the notebook opens Process and the phone opens About. Contact is another view of the same phone.

| Local address | What it opens |
| --- | --- |
| [/?intro=eye](http://127.0.0.1:8943/?intro=eye) | Eye until the visitor chooses Enter studio or presses Enter, Space or Escape |
| [/?intro=off](http://127.0.0.1:8943/?intro=off) | Desk without the automatic intro |
| [/?view=work](http://127.0.0.1:8943/?view=work) | All six projects |
| [/work/fkd](http://127.0.0.1:8943/work/fkd) | An individual case with its materials |
| [/__loader](http://127.0.0.1:8943/__loader) | Local season viewer for the laptop display |
| [/__character/](http://127.0.0.1:8943/__character/) | Local character viewer |

## Edit and build

Open [Portfolio.code-workspace](Portfolio.code-workspace) in VS Code. **Ctrl+Shift+B** rebuilds the generated files. **Run Task → Portfolio · http://127.0.0.1:8943/** builds and serves the project. Set `PORTFOLIO_PORT` to change the server port. The workspace groups related styles, hides archived bundles and excludes captures from search.

Run from the root with Node.js 24 and Python. The checked-in site has no package installation step. FFmpeg is only needed when updating images or thumbnails.

```sh
node scripts/build.cjs
node qa/loader-scene/gaze.test.cjs
python scripts/release-manifest.py qa/site-review/local-manifest.json
```

| Change | Edit here |
| --- | --- |
| Eye, reflections, character palette, colour separation | [eye.js](scripts/intro/eye.js) |
| Tracking, inertia, pupil size, blinking | [gaze.js](scripts/intro/gaze.js) |
| Entry timing, input, progress and accessible exit | [intro.js](scripts/intro/intro.js) and [intro.css](scripts/intro/intro.css) |
| Markup, loading order and recovery | [entry builder](scripts/adapt-entry-shell.cjs) and [recovery](scripts/entry-recovery.js) |
| Desk, navigation and route history | [entry flow](site/entry-flow.js), [composition](site/studio-composition.js) and [UI](site/portfolio-ui.js) |
| Projects, translated text and preview images | [catalogue instructions](authoring/README.md) |
| Work board, camera and case | [gallery](site/work-gallery.js), [camera](site/work-camera.js) and [viewer](site/case-viewer.js) |
| Seasonal lake on the laptop | [loader-scene.js](site/loader-scene.js) |
| Work character | [character guide](docs/CHARACTER-SYSTEM.md) |

The two HTML files, `portfolio-i18n.js`, `locales.json` and `portfolio-data.json` are generated. Edit their sources and run the build. Use `node scripts/build.cjs --media` after changing images. The active application does not import the archived Next.js export in `site/_next/`. Older render adapters and dated QA reports describe that export.

See the [entry contracts](scripts/ENTRY.md), [review and release checklist](docs/HANDOFF.md) and [deployment notes](DEPLOYMENT.md). Publish only the validated contents of `site/`. Keep noindex, analytics settings, credentials and the original source assets separate from editorial changes.

## Assets

Desk artwork and its earlier revisions are documented in [PAPER-HOME.md](scripts/PAPER-HOME.md). The [navigation](site/assets/nav-reference/SOURCE.md) and [walker](site/hero/walker/SOURCE.txt) retain their original attribution. Check the source terms before reusing those assets elsewhere. The eye is drawn from code. No reference footage is needed to run it.

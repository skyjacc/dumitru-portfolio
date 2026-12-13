# Portfolio handoff

The active application runs from `site/` without a client framework. [README](../README.md) lists the current editors and local routes. [ENTRY](../scripts/ENTRY.md) describes the lifecycle. [The December review](REVIEW-2026-12-13.ru.md) records the measurements and limitations.

## Runs from a clean checkout

Use Node.js 24 and Python 3.10+ in the repository root. The default build uses only their standard libraries. FFmpeg is optional for media regeneration. Development captures, local work files and accounts are unnecessary.

```sh
node scripts/build.cjs
node qa/loader-scene/gaze.test.cjs
node qa/resident/life/life.test.cjs
python scripts/serve.py
```

The Python server resolves localized static pages, redirects older Stories links, returns a true 404 for missing pages and serves local-only season and character viewers. A simple file URL cannot exercise the same paths. Leave the local server running for the following checks.

## Search coverage

Run these checks against the local server. The first uses only Python, and the other two use Playwright. The crawl checks canonical URLs, language pairs, metadata, structured data, internal links, redirects, images and error pages. The browser checks compare the rendered and non-scripted pages and exercise navigation, language switches and the reading dialog. They also check that the gallery does not load the desk on direct entry, the first trip home restores the artwork and the profile grid uses thumbnails.

```sh
python qa/seo-audit/check.py --url http://127.0.0.1:8943
python qa/seo-audit/browser.py --url http://127.0.0.1:8943
python qa/seo-audit/browser.py --engine webkit --url http://127.0.0.1:8943
```

Repeat the crawl with `--url https://kisho.work` after publication. This includes the www and hosting-domain redirects. Check Google Search Console separately for the crawler's last fetch and the indexing decision. [The December search audit](SEO-2026-12-13.ru.md) links to the property, crawl rules, sitemap and reports.

## Browser coverage

The browser scripts need Playwright for Python with Chromium and WebKit installed. The video check needs Chrome with H.264 playback. Use `--axe <path-to-axe.min.js>` on either check script for accessibility scans.

```sh
python qa/loader-scene/check.py --watchdog --output qa/site-review/intro
python qa/loader-scene/check.py --engine webkit --output qa/site-review/intro-webkit
python qa/site-review/check.py --channel chrome --video --images --out desktop
python qa/site-review/check.py --engine webkit --phone --images --out mobile
python qa/site-review/check.py --phone --reduced --out reduced
python qa/site-review/interactions.py
python qa/site-review/measure.py --work --out qa/site-review/timings
python qa/site-review/measure.py --devices mobile --throttle --runs 1 --out qa/site-review/slow
```

Pass `--url` for another server. The browser checks intercept the analytics script. The clipboard exercises substitute a test clipboard. The scripts do not send mail or submit forms. Measurements are local lab samples. Report the browser, viewport and throttle alongside the results.

The JavaScript suites use the Node Playwright package and the installed Chrome browser. Make `playwright` available to Node or set `PLAYWRIGHT_MODULE` to the installed package path. Set `REVIEW_ORIGIN` to the test origin when using a non-default port.

```sh
node qa/work-gesture-regression/history-camera.cjs
node qa/resident/rig/redesign-check.cjs
node qa/resident/redesign-smoke.cjs
```

## Visual review

- Follow a slow diagonal, reverse quickly, rest in the centre and move away. Check the lid, highlights and pupil on `/?intro=eye`. The eye should follow the pointer smoothly, return to idle after touch and remain static under reduced motion.
- Check normal entry, immediate skip, direct links, inactive tabs, failed critical requests and disabled JavaScript. No visitor should be stranded on the intro.
- Check the desk in all three languages. Use the laptop, phone and notebook, then return via Back or Escape. Verify profile photos and both contact actions.
- Pan and pinch the board, open a real card link and inspect its four materials. Try a swipe, keyboard arrows, full-size view, a video and return to the same camera. Check the selected slide after Forward.
- Inspect both portrait and landscape layouts. A browser emulation run is distinct from a physical device test.

## Release boundary

Use a fresh export path each time.

```sh
python scripts/release-manifest.py qa/site-review/rc-manifest.json --export qa/site-review/rc-export
```

The exporter applies exact relative paths in [site/.vercelignore](../site/.vercelignore), checks referenced files and emits SHA-1 and size per path. To test the export locally set `PORTFOLIO_STAGE` to that directory, choose a free `PORTFOLIO_PORT` and start `python scripts/serve.py`. The export has no QA viewers.

Publish the export as a static project with [vercel.json](../site/vercel.json) at its root. Keep the existing domain, analytics and indexing choices. Verify the deployment ID, route rewrites, HTML and asset hashes on the public alias before calling a release complete. The archived renderer, source media, test data and development docs stay outside the deployed file set.

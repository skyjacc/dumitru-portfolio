# Entry, transitions and fallbacks

## Build order

Run `node scripts/build.cjs` at the repository root. It validates [project metadata](../authoring/README.md), writes the three dictionaries, compiles the browser translation helper and generates a document for each route and language, a separate error page, crawl rules and an image sitemap. With `--media`, FFmpeg updates the responsive desk copies, project thumbnails and profile thumbnails before HTML generation. Syntax checks cover the inline scripts and the JavaScript files at the root of `site/`.

[adapt-entry-shell.cjs](adapt-entry-shell.cjs) defines the CSS and deferred script sequence. Each page includes the catalogue, image candidates and failure handler. Only the three homepages include the [eye modules](intro/). Each page preloads its own main image. Direct gallery visits load the desk cutouts on the first visit to a desk scene. The walker frames wait for Home. The public entry has no dependency on the old compiled renderer. The original bundle and its historical adapters remain available for provenance. Do not run a historical patch sequence on the current site.

## Intro

- Each language homepage starts the eye while the studio loads. A native progress element counts eleven deferred scripts and the three clickable desk images. Failed images settle their own slots. The image wait is bounded.
- [eye.js](intro/eye.js) prepares a glyph atlas and a seeded grid in batches on resize. The controller yields after a 12 ms budget check between rows of ink or columns of the grid. A skip, resize or hidden tab can interrupt this work. The previous bitmap stays on screen until the replacement is ready. Subsequent frames update only the rectangle around changed cells. [gaze.js](intro/gaze.js) integrates velocity in seconds, applies the pupil response independently, and requires a sustained central fixation to trigger the reflex.
- [intro.js](intro/intro.js) owns input and handoff. Normal motion allows 1,750 ms from initialization and a 190 ms exit blink. The visitor can skip immediately. Entry waits for usable controls if resources are still arriving. The desk reveal then runs independently for 410 ms.
- The explicit `/?intro=eye` preview stays open until dismissed. With reduced motion the preview is static and normal visits bypass the animated intro. Direct project links and `?view=…` also bypass it.
- Background tabs suspend drawing. Handoff cancels the frame and timers, releases the canvas, removes listeners and removes the loader. No pointer data is stored. The separate [seasonal renderer](../site/loader-scene.js) now lives inside the laptop.
- [entry-recovery.js](entry-recovery.js) shows the original localized article with retry and email links if a critical script fails or the studio is still unavailable after eight seconds. If the article has not yet been parsed, the retry screen provides direct links to the six projects. When the runtime recovers, the text returns to the dialog. An explicit preview outlives that watchdog once the core is ready. The no-script page exposes the same destinations.

## Routing

[entry-flow.js](../site/entry-flow.js) maps `/`, `/work`, `/process`, `/about`, `/contact` and `/work/<key>` to the studio. The language prefix is empty for English, `/ro` for Romanian and `/ru` for Russian. Each URL identifies its own language even if a different preference was previously saved. The old `?view=…` addresses and Stories links redirect permanently. The browser removes redundant query parameters on entry. Unknown paths return HTTP 404.

[page-model.cjs](page-model.cjs) is shared by the build and the deferred translation module. It computes the page title, canonical URL, reciprocal language links, social metadata, structured data and text view from [pages.json](../authoring/pages.json). The generated HTML contains the article and links. With JavaScript, the article moves into an accessible dialog. Without JavaScript, the same article is the main content. Route changes update these fields in place. History changes restore both the active scene and the language.

The public bridge is `window.portfolioEntry`. It exposes `ready`, `mode`, `pending`, `enterWork()`, `showHome()`, `back()` and `open(key)`. Subscriptions use `portfolio:entryintent`, `portfolio:entrystate` and `portfolio:entrysettled`. A generation token prevents late transitions from overwriting newer ones. The selected scene owns focus. Inactive scenes are inert.

The composition module controls three desk arrangements and preserves its progress through a visit. The outer desk clips overflow so moving focus cannot scroll the entire scene. The Process and phone panels scroll independently. About and Contact share the same enlarged phone. The photo grid requests 256 or 352 pixel WebP previews on About intent. See the [phone integration notes](../docs/PHONE-SCREEN.md) for scaling and rotation. Opening a photo requests the original JPEG. Escape first returns from a photo or contact view to the profile. Home exits to the desk unless a native control owns that key.

## Gallery

[work-gallery.js](../site/work-gallery.js) owns the board and viewer. [work-camera.js](../site/work-camera.js) bounds movement in world coordinates and preserves the settled centre and zoom. A drag suppresses the link activation associated with it. A new pointer starts a new gesture. Keyboard zoom uses +, − and 0.

[case-viewer.js](../site/case-viewer.js) uses a native horizontal scroll track, snap points and a modal dialog for stills. Videos have native controls, a poster and no automatic playback. Selecting a slide updates the caption, toolbar, history state and character geometry. Back restores the selected card and camera. `window.portfolioRuntime` exposes the current key, material index, moving state and camera to controls and tests.

The character modules load on demand in Work or Detail. The desk walker, lake and click effects are optional modules. See [the handoff](../docs/HANDOFF.md) for the verification commands and [the character guide](../docs/CHARACTER-SYSTEM.md) for the rig.

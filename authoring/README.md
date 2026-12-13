# Project catalogue

[projects.json](projects.json) holds six public cases. Each active case requires a unique lowercase slug, a title, an HTTPS destination and an ordered list of materials. The build reads the first image as the cover. Legacy position and cover fields are retained for the archived renderer.

1. Place the WebP images, MP4 clips and WebP posters in `site/assets/projects/<id>/`. Use paths relative to `site/` in [projects.json](projects.json). Every material needs a unique ID and a type of `image` or `video`.
2. Record the displayed width and height in [project-media-frames.json](../scripts/project-media-frames.json). Each key includes the leading slash. Remove unused keys.
3. Edit the EN, RO and RU project labels and descriptions in [make-i18n-data.py](../scripts/make-i18n-data.py). Keep one label per material, in the same order as the catalogue. Edit [pages.json](pages.json) for the full reading view, metadata and descriptive alt text in each language. Keep image descriptions in the order of the materials. Use the existing case key in all three languages. Add a 1200 × 630 JPEG of the project to `site/assets/social/<key>.jpg` for link previews.
4. Run `node scripts/build.cjs --media` from the root with Node, Python and FFmpeg available. For text-only changes run `node scripts/build.cjs`. Inspect the generated site and review the diff before publishing.
5. Check every material in both screen orientations, keyboard navigation, Back, full-size view, external destination and languages. If the number of cases or slides changes, update the board spacing, test fixtures and QA counts.

The build validates the assets, writes the compact catalogue and dictionaries, then embeds the case metadata in the entry shell. Work fetches small covers and requests full-sized sources on demand. Reference video, private capture URLs, raw art and QA recordings are kept outside the public directory.

The optional capture utility in `szgraph/` uses Playwright. The season preparation script in `loader-gen/` uses local PNG sources, Pillow and NumPy. Neither is required to build the portfolio with the committed media.

# The Wrong Path · seasonal 404 studies

Three interactive ASCII landscapes and a calendar for comparing them. All files stay in `authoring/wrong-path/`. The public 404, the entry build and the deployment configuration are unchanged.

![The Lake jetty on 9 December, 18 January and 9 March, at 21:00](preview/lake-seasons.png)

## Open the gallery

Run this from the repository root with Node.js 18 or newer. The build uses only built-in modules.

```sh
node authoring/wrong-path/build.cjs
```

Open `authoring/wrong-path/dist/index.html` in a browser. The gallery works from disk. Each scene is also a self-contained HTML file. The **Home** sign opens the public portfolio at `https://kisho.work/?intro=off`. Space or the corner control pauses the landscape. With reduced motion enabled, the landscape starts still.

| Scene | Desktop | Phone | Details |
| --- | --- | --- | --- |
| Mist | [Trail](preview/Mist.png) | [Portrait](preview/Mist-phone.png) | A winding trail, drifting fog, thawing footprints and early flowers |
| Lake | [Jetty](preview/Lake.png) | [Portrait](preview/Lake-phone.png) | Moving reflections, ice around the piles, cracks and channels in spring |
| Whiteout | [Pass](preview/Whiteout.png) | [Portrait](preview/Whiteout-phone.png) | A pale ridge, pine needles, poppies and passing birds |

The scene follows the local device clock. A 24-second motion loop runs independently of the annual cycle. Snow and ice have separate curves. The weather is an artistic model of a northern year. It uses no location or forecasts.

## Compare seasons

Open `dist/Year.html` for the Russian-language viewer. Choose a scene, move the date and time sliders, or press **Проиграть год** to play the year in about 42 seconds. **Сейчас** uses device time. **На весь экран** opens a standalone scene with that date and time. The calendar runs from November through October so winter remains continuous. The readouts show snow relative to its annual maximum and ice as a fraction of visible lake area.

Append a query to the file URL to reproduce a view.

| Example | View |
| --- | --- |
| `Year.html?scene=Lake&day=343&hour=21` | First ice in the evening |
| `Lake.html?day=18&hour=21` | Frozen lake |
| `Mist.html?season=thaw&hour=14` | Thaw in the hills |
| `Whiteout.html?day=168&hour=13` | Summer flowers |
| `Mist.html?season=classic` | Original palette without seasonal effects |

`day` runs from 1 to just below 366 and `hour` from 0 to just below 24. Fractional values work. The model splits a normal 28 February across 28 and 29 February in leap years. Seasonal shortcuts are `earlywinter`, `winter`, `latewinter`, `thaw`, `spring`, `summer`, `autumn`, `lateautumn` and `classic`.

## Edit and verify

- [Build](build.cjs) assembles the shared layers and each landscape in a private script scope. Edit [src](src/) and rebuild. Local outputs in `dist/` and `exports/` are ignored.
- [Calendar](src/calendar.js) computes the daily curves. [Weather](src/weather.js) distributes snow, light, pollen and foliage. [Ice](src/ice.js) supplies the frozen surface used by [Lake](src/Lake.js).
- [Mist](src/Mist.js) reads one grayscale byte per pixel, in row order, from two original terrain studies. The build embeds `terrain/wide.bin` (460 × 271) and `terrain/narrow.bin` (215 × 424). [Whiteout](src/Whiteout.js) draws the pass and poppies procedurally.
- [Rendering](src/core.js), [timing and input](src/main.js) and [lettering](src/sign.js) are shared. [Year viewer](src/year.js) sends only the most recent date to the embedded scene.

```sh
node authoring/wrong-path/check.cjs
```

This rebuilds the gallery and checks its local links, the calendar, the year boundary, leap day, snow and ice peaks. For browser tests, use Python 3.10+ and Playwright with Chromium and WebKit installed.

```sh
python -m pip install playwright
python -m playwright install chromium webkit
python -X utf8 authoring/wrong-path/check.py
```

The browser tests cover offline viewing, keyboard and touch interaction, reduced motion, Home with and without JavaScript, the 24-second loop and the distinction between moving waves and still ice. They intercept Home locally. Mobile WebKit is an emulated viewport.

## Optional video export

With the gallery built, Python Playwright, Chromium and FFmpeg with libx264 on the system path, run the following command. Omit `--scene Lake` to render all three clips. Move existing clips before rendering them again.

```sh
python -X utf8 authoring/wrong-path/render.py --scene Lake
```

Each clip in `exports/` covers a year in 24 seconds at 1280 × 720, 30 fps, with no sound. The renderer samples fixed dates and times, so capture speed does not affect the duration. Fonts and rasterization can vary by machine.

# Resident — current local system (living sketch, 2026-12-02)

The Work/Detail resident was redesigned on 2026-12-02 (direction A, "living sketch"): a light hand-drawn figure with a small expressive face and a red scarf, angle-based animation, 48 actions, a session-only mood, press-to-greet, and physics drag/throw. Older documents ([brief](CHARACTER-BRIEF.ru.md), [appearance](CHARACTER-APPEARANCE.ru.md), [implementation brief](CHARACTER-IMPLEMENTATION-BRIEF.ru.md)) describe the superseded pencil figure; their ownership rules still apply where this file does not override them.

Scope is unchanged: the SVG resident owns **Work and Detail only**. The eye owns the loading screen. The seasonal lake appears inside the laptop on Home. Home keeps the original raster walker (`character-runtime.js`); About/Process stop and hide the resident (scheduler, frames, fixtures, input). There is no public pause button or persisted pause preference.

## Run and inspect

```sh
python scripts/serve.py
```

- Portfolio: `http://127.0.0.1:8943/`; developer viewer: `http://127.0.0.1:8943/__character/` (injected by the local server from `qa/resident/viewer.js`, never published). It lists every rig action and scheduler activity, shows mood and flight state, and offers speed, interrupt, pause, reduced motion, joints/contacts and seed.
- Geometry check (all actions × phases × progress × facing, plus a contact sheet `qa/resident/rig/redesign-sheet.png`): `node qa/resident/rig/redesign-check.cjs`.
- Scheduler tests (fake clock, 28 cases including mood and motifs): `node qa/resident/life/life.test.cjs`.
- Real-site smoke (desktop Chromium 1440×900 and WebKit phone 390×844: visibility, wheel zoom out/in, zoom while selected and while dragging (height follows camera zoom within 4 %), pause without frames, press/Escape, arrow walk, Enter, drag → dangle → throw → landing, reduced motion, every project's Detail motif, console errors): `REVIEW_ORIGIN=http://127.0.0.1:8943 node qa/resident/redesign-smoke.cjs`; screenshots and `report.json` go to `qa/resident/redesign/`.

## Responsibilities

| File | Responsibility |
| --- | --- |
| `site/studio-character-rig.js` | Pure geometry and SVG drawing. 120×200 box, floor y=188. Angle pose model, IK targets resolved to angles, 48 clips, face, scarf, props, fixtures, metrics. `StudioCharacterRig.solvePose(input)` is DOM-free. No timers or RAF. |
| `site/studio-character-life.js` | One scene clock: finite approach/prepare/perform/finish, weighted choice, cooldowns, history, priorities, soft interrupts, context, project motifs, session mood, `tap()` reaction choice. |
| `site/studio-companion.js` | Site integration in Work/Detail: world/DOM anchors, safe space, card masks, pointer/keyboard input, dangle pendulum, ballistic throw, landing, press reactions, walk-to-place, blink timers, gaze, observation API. |
| `site/studio-companion.css` | Line colour/width scaling, scarf/face widths, narrow hit strokes, blink state, focus, forced colours, immediate hiding outside Work/Detail. |

## Appearance

- Line `#e9e4d6` (`--resident-pencil`), accent `#e2553a` (`--resident-accent`) used only for the scarf and accent marks (chart line, paint strokes, flower head, notes, flash). Forced colours map both to `CanvasText`.
- One line-width owner: the companion sets `--resident-line = 1.7 / scale`, so the stroke stays ≈1.7 px on screen; the rig never uses `vector-effect`. Back arm/leg are drawn at 58 % opacity.
- Irregular oval head, eye dots, brows and a mouth per expression: `neutral, happy, laugh, surprise, focus, think, sleepy, calm, yawn, annoyed, dizzy`. A neutral face follows mood (annoyed / sleepy / happy).
- "Boiling" line: three deterministic contour variants switch every 125 ms of scene time while frames are already running. Idle without frames stays still.
- Scarf: a band and two tails trailing backward; wind comes from walking, dangling speed and flight, plus finite flutter during frames. Under a swing the tails follow gravity.
- Bones: torso 48, upper arm 26, forearm 25, thigh 35, shin 36, neck 7, head radius ≈14. Lengths never change (checked).

## Pose model

A pose is `{root, hip, lean, tilt, la, ra, ll, rl, …}`. Angles: 0 = straight down, positive = toward the facing direction. Arms are relative to the torso, legs are world angles. A limb may instead be an IK target `{x, y, bend}` in box coordinates; `resolve()` turns targets into angles once, so all blending is in angle space and elbows/knees cannot flip. Roots: `ground` (lowest planted point — feet by default, `plant` can name one foot — sits on the floor), `seat` (hip at y=150), `free` (explicit hip; dangling, meditating, sitting on the floor). `air` lifts a grounded pose (jumps).

Phases: `prepare` blends from the actually drawn pose (or runs a clip's own `enter`), `perform` runs the clip, `finish` runs the clip's `exit` or blends the captured pose to neutral. Interrupted finishes always start from the current pose. When the companion switches perform-phase locomotion (walk → idle, lift → land), the rig blends over 170 ms using the caller's `clock` and reports `settling`; the companion keeps finite frames only until it ends.

## Actions (48)

| Group | IDs |
| --- | --- |
| Locomotion (companion-driven) | `idle, walk, turn, lift` (dangle), `land, tumble` (sit-down with stars and get-up) |
| Reactions (in place) | `look, wave, nod, surprise, laugh, shrug, bow, annoyed, dizzy, yawn` |
| Work | `work` (typing / thinking / mouse), `sketch, note` (11 menu, 12 schematic), `chart` (draws a rising line on an easel board), `photo` (camera + flash) |
| Rest | `coffee` (table mug pickup, sip, put back), `read` (book / menu / schematic), `stretch` (3), `sit, sleep` (Zzz), `phone, meditate` |
| Exercise | `pushups` (crouch → plank → reps → stand), `squat, balance` |
| Play | `game, controller, sword, celebrate, dance` (notes), `kick` (paper ball) |
| Creative | `pen, plane, crumple, juggle, paint` (easel + palette, red strokes) |
| Explore | `inspect` (shows the project's prop when held), `measure, peek` (card-edge grip), `fetch, carryFlower` (ANDRA flower story), `fix` (wrench) |

Footprints for safe-space checks live in `StudioCharacterRig.footprints`; a new clip needs both its rig behaviour and a suitable footprint, plus a `define()` entry in life if it should be scheduled.

## Projects

`StudioCharacterLife.config.motifs` maps project keys to the Detail reaction, an optional follow-up and the prop shown by `inspect`:

| key | Detail | held |
| --- | --- | --- |
| andra | inspect → fetch → carryFlower | flower |
| btb | measure | ruler |
| fkd | fix | wrench |
| ora | read (variant 12, schematic) | schematic |
| bonanza | read (variant 11, menu) | menu |
| szgraph | chart | chart |
| any other key | inspect → note | — |

Adding a case needs no code; add a line only for a special motif. Material changes trigger a short look/note. Activities are a fictional character's behaviour, not biography.

## Mood (session only)

`life.getMood()` returns `{joy, irritation, energy}` in 0–1, computed lazily from timestamps (no timers) and never stored. Joy and irritation relax to baseline with a 40 s half-life; energy falls with visitor inactivity (to ≈0.15 after 4 min) and recovers on any interaction.

- Press: joy +0.12 and a mood-chosen reaction (wave/nod/surprise/laugh; laugh/wave/bow when happy; shrug/annoyed when irritated; surprise/yawn after a long idle). Four presses within 2.5 s → irritation +0.42 and `annoyed`.
- Hover: look/wave, or `shrug` while irritated.
- Carry: joy up a little. Throw: gentle → joy up; impact above 900 (scale-normalised px/s) → irritation up.
- Weights: high joy doubles play/dance; irritation favours rest; low energy strongly favours rest and `sleep`, high energy suppresses sleep.
- Frames carry `mood`; the rig uses it for the neutral face and dangling expression.

## Interaction

- **Press** (click, tap, Enter/Space on the focused figure) plays the reaction and toggles selection (`aria-pressed`). While selected, a press on free board space makes him **walk** there (single-pointer alternative to dragging); a press on a control or card cancels selection; Escape restores the selection origin.
- **Drag** (only the narrow body/head hit strokes; pointer capture): after 4 px he dangles from the grabbed point. A damped pendulum (g = 3600·scale px/s², length 82·scale) is driven by horizontal pointer acceleration; legs kick, scarf flies. **Release**: velocity from the last 90 ms → a ballistic arc (same gravity) to the nearest free spot about 30 local units below the release point, `land` for soft impacts, `tumble` (≈1.9 s, stars) for hard ones. Grabbing him mid-flight catches him. Pointer cancel, lost capture, blur or section change restore/settle without physics.
- **Keyboard**: Tab reaches the figure in Work; arrows walk a short step (Shift: longer); Enter/Space press; Escape cancels. Moves and landings are announced in the existing live region; the accessible name is localised (EN/RO/RU) and describes press, drag/throw and arrows.
- **Gaze**: on fine pointers the head and pupils follow the cursor in idle-like poses (also while selected); it eases out when a scene starts and never during contact-sensitive scenes.
- **Blink**: two bounded timers (2.6–6.4 s apart, 140 ms closed) toggle `data-blinking`; no CSS animation loop. Stopped when hidden, outside Work/Detail and under reduced motion.
- **Detail**: decorative only (no focus, no pointer interception); it reacts to the project and materials.
- **Reduced motion**: static stance; presses show one still reaction pose; drag moves without pendulum and release places immediately with no flight; no boil, scarf flutter or blink.

## Coordinates, masks, furniture

Unchanged contracts: Work position is saved in world units and projected through `portfolioWorkGeometry()`. In Work the size is a world size too: `render()` always uses `worldScale()` (camera `unitScale` × a fixed ratio), so wheel/pinch zoom rescales him like the cards in every state — idle, scenes near cards (project and viewport-edge anchors), press reactions and selection, walking, dragging (the grabbed point stays under the pointer) and flight (simulated in the start camera and re-projected each frame). Smaller fallback scales are Detail-only; Detail anchors to the front card; peek/fetch mask the body against the measured card while the gripping hand stays in front; safe-space selection uses action footprints and protected rectangles, with `no-safe-space` instead of covering controls. Fixtures (`desk, sketch, seat, coffee, flower, chart, paint`) live in the separate noninteractive `#companion-fixtures` host at the scene anchor and stay in place while the figure is carried. Coffee/flower/chart/paint fixtures may remain through quiet reactions; the next unrelated activity or teardown cleans them up, owner-token aware.

## API

`portfolioCompanion`: `getState` (adds `mood` and `flight` to the earlier fields), `refresh, play, pause, setExternalPause, setDebug, setReduced, seed, stop, destroy`. `StudioCharacterLife.create(adapter)` adds `tap()` and `getMood()`; `StudioCharacterLife.config.mood` holds the tuning values. `StudioCharacterRig` exposes `width, height, floor, actions, footprints, lengths, solvePose, create`.

## December 13 checks

The static Work board exposes `window.portfolioWorkGeometry()`. The resident modules load on demand using that geometry. The pose test covers 2,016 poses across 48 actions. The scheduler passed 28 checks. The browser suite passed 52 checks. The separate [touch regression](../qa/site-review/interactions.py) also exercises two-finger zoom and reset on an emulated phone.

## December 2 baseline

Verified on 2026-12-02 on the shared checkout with SZGraph in the gallery (port 8943): rig check 48 actions / 2016 poses with 0 failures, scheduler 28/28, real-site smoke 52/52 including the zoom checks (`qa/resident/redesign/report.json`). Zoom checks run on desktop only (mouse wheel); phone pinch was not automated. Emulated WebKit is not a physical phone check.

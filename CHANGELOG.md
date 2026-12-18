# Changelog

## Model fixes and checks

- Speed of sound: the temperature is converted to kelvin with 273.15 (the original page used 270.15, so it calculated for air 3 °C cooler than entered). At 25 °C the speed is 346.3 m/s instead of 344.5 m/s, and every length grows by about 0.5 %
- Cutoff of the top hole: the spacing now reaches to the hole below the thumb hole, the one its position is solved against (the thumb hole is closed for its note). It used to reach to the thumb hole, which gave too high a value, or "—" when the thumb hole had no position
- Cutoff of hole 6 when the lowest hole is closed: the spacing reaches to the tube end; it used to show "—" (NaN)
- The end effect factor is documented: the default 0.5 × bore is larger than the textbook 0.31 × bore on purpose, because it makes up for wall friction (tooltip, legend, `acoustics.js`, README)
- New `tools/`: export the page's designs and check them against a transfer-matrix model with wall losses (`tmm_check.py`), or solve exact positions with it (`tmm_solve.py`); the same in D for rdmd (`tmm_check.d`, `tmm_solve.d`, sharing `tmm.d`); results and references in `tools/README.md`
- Golden fixtures regenerated (lengths and cutoffs). In inches, key 1 HB-trad no longer needs its thumb hole reduced, so the inch cap tests use key 2

## GitHub Pages

- Published at https://crimaniak.github.io/wisizer/ by a workflow that runs the tests and then deploys `src/` on every push to `main`

## Settings line

- Settings for the whole page have their own first line: Measure in, notation, A freq and temperature (°C = °F); the instrument row below keeps design, key, intonation and tube. The temperature left the bottom row of the hole table, where its cell stays empty so the slide keeps its column

## Entered values kept by name

- The browser's own form restore is off (`autocomplete="off"`): Firefox matched restored values to fields by position, so after a page update they landed in the wrong fields (the end effect factor became the temperature, the cents field the old slide length)
- Instead `FormSession` saves the entered values by field name in `sessionStorage` after every change, with the ⓘ cap icons, and the page restores them at start: a reload or going back keeps them in Firefox and Chrome alike (Chrome kept nothing on reload before). A new tab starts as soprano D. Unknown names and values that do not fit their field are skipped; a save from another version is ignored; without storage the page just forgets
- The form is reset at start, so values a browser restores anyway cannot mix in; the "pageshow" recalculation for Chrome's late restore is gone

## Slide fields

- The slide's cents field is a number field wide enough for its value, with a space before "cents"; with no number of cents (or no end note) the slide length shows "—" instead of "NaNmm"

## Note name notation

- New "notation" selector: English (C, C♯, D, E♭ … B♭, B), German (Cis, Es, B = B♭, H = B …), SPN (scientific pitch notation: D5, C♯6; octave numbers replace Low/Bass) and Solfège (fixed do: Do, Re, Mi …). It relabels the key list, the note columns, the end note, the header and the diagram title; the design itself does not change
- Sharps and flats are written with the music symbols ♯ (U+266F) and ♭ (U+266D) instead of # and b, in every notation, the key list and the legend
- The key list is generated from the notation: in English the 5th key now reads "E♭" like its header and note fields (it read "D#")
- `Music.notePitch` finds the note as before and adds the nearest octave; `Notation` names a pitch
- The note fields are one character wider so "Sol#" fits
- The header shows "?" instead of "undefined" when the end note has no name (end frequency 0)
- Golden fixtures: the notation field in every scenario; the hidden key name `key2` loses its trailing no-break space; 6 notation scenarios

## Hole names

- Table rows use the legend's and the diagram's hole names: T1, Th, T2, T3, B1, B2, B3 (were L1, LTh, L2, L3, R1, R2, R3); finger spacing labels follow (T1-2, T1-Th, T2-3, T1-3, B1-2, B2-3, B1-3). A test keeps rows, diagram labels and legend in step

## Label tooltips

- Field labels show the legend's explanation as a tooltip (title attribute), marked with a dotted underline and a help cursor; `tests/legend.test.js` fails when a tooltip and its legend entry drift apart, or a legend entry has no label

## Page start

- With no values stored by the browser, the page starts as the soprano D whistle (key "D") instead of an empty page full of NaN / Infinity
- Values the browser restores are kept and calculated as they are, typed hole sizes included. Firefox restores them before the page script starts. Chrome restores them on back/forward only after the start, which used to leave the header and diagram describing the start while the fields showed the restored values; the page now recalculates at "pageshow" when the inputs differ from the start

## Holes too large for their note

- A hole whose position equation has no solution (too large to sound its note above the next hole) shows "too large", with a hint to make it smaller, instead of NaN; spacings and cutoffs that depend on it show "—". The diagram leaves such a hole out instead of drawing it at a NaN position
- Sizing caps every hole: after a key or tube change, a hole too large for its note is reduced to the largest size that fits, rounded down (drill sizes for a picked or typed tube, 0.1 mm / 0.001" for a key). Holes are capped bottom-up, since each is placed against the one below. Before, the thumb hole came out too large in key 1 and key 4 (HB-trad) and for D on the wider catalog tubes, and a lower hole on the 1" and 3/4" Schedule 40 tubes in the highest keys. Now every hole fits in all 1728 key/tuning/unit/tube combinations. A diameter typed by the user is never changed
- A capped hole gets an ⓘ icon before its diameter; its tooltip (title, also the aria-label) gives the sized and the capped diameter and why. Typing that diameter removes the icon; the next sizing (key, tube or unit change) replaces all icons
- Only the hole that is too large shows "too large"; holes above it, which cannot be placed because each hole is placed against the one below, show "—"
- The diagram follows such a change: it used to keep the previous drawing whenever the top hole had no position; now unplaced holes are left out, and a design that cannot be drawn at all clears the diagram

## Refactoring, phase 6 (SVG diagram)

- The diagram is drawn as SVG; the jsGraphics library (`wz_jsgraphics.js`, 2005) is removed
- `WhistleRenderer.layout()` describes the diagram as plain shapes in px; `SvgPainter` turns them into an `<svg>` (coordinates rounded to 0.001 px); a first step painted the same shapes with jsGraphics and reproduced every golden drawing exactly
- Fixes a DOM leak: every recalculation added a new layer of drawing elements on top of the old ones (97 → 633 elements after five changes); each draw now replaces the single SVG
- The Draw button moved out of the diagram area (it sat inside the drawing container); the stray "canvas" label next to it is gone
- Golden fixtures: diagram entries are now the SVG elements; a one-off check confirmed they match the previous jsGraphics geometry within 0.001 px in all 81 drawn scenarios

## Refactoring, phase 5 (UI layer)

- `whistle-designer-13.js` replaced by three classes: `FormAdapter` (reads the form into a `WhistleDesign`, writes results; spacing fields are a data table), `WhistleRenderer` (diagram; named palette and layout constants) and `App` (event wiring and page flow, no globals)
- Events are attached from JS; the 31 inline `onchange` attributes, the Draw button's `onclick` and the inline resize script are gone; the resize listener is registered once
- Header is built with DOM calls (calibration note is an `em.calibration-note` element) instead of an HTML string
- Test page drives the app through change events; golden fixtures unchanged by the refactor
- Tube picker: standard tubes from `tube_sizes.json` grouped by material, with the material's pros and cons from `common_tubing.json`; "custom size" keeps any entered OD and wall, and the picker follows the entered size (a typed catalog size selects that tube, any other size shows "custom size")
- `tube-data.js` is generated from the JSON files (`npm run build:tubes`) because a page opened from disk cannot `fetch()` JSON; a test fails while it is out of date
- `TubeCatalog` validates the data (numeric sizes, positive bore, unique names); catalog sizes keep 0.01 mm / 0.0001" precision
- Golden fixtures gain the picker field (custom in all existing scenarios) and 4 picker scenarios

## Refactoring, phase 4 (units and presets)

- New `units.js`: `UnitSystem` (`METRIC`, `IMPERIAL`) with `toMm`, `fromMm`, `round`, `roundValue`, `format` replaces the `{K, R, U}` triple and `roundUnit(x, K, R) + U`; `Temperature.celsiusToFahrenheit` replaces `t * 9 / 5 - (-1) * 32`
- New `presets.js`: tube tables per unit system, key → tube size lookup, and `SizingRule` (`TUBE_SIZING`, `KEY_SIZING`); `HoleInit` and `TubeChange` now share `applySizing` and differ only in the rule
- Rounding fix: default sizes are rounded from the exact bore × ratio; the old key-change formula lost exact ties to floating-point error (key 1 in inches: hole 3 0.375" × 0.46 = 0.1725" gave 0.172", now 0.173"). Golden fixtures change for those 3 scenarios only

## Refactoring, phase 3 (music.js)

- `calculator.js` replaced by `music.js`: `Music.midiToFreq` (now the exact `calib * 2 ** (n / 12)`), `centsOffset` (number) + `formatSigned` (text) instead of the mixed-type `centsDiff`, `normalizeOctave` + `noteName` instead of `freq2Note`
- Intonations are objects in `Music.INTONATIONS` (page select order): `RatioIntonation` for Just and HB-trad, `TemperedIntonation` for ET, each with `scale(key, calib)`; replaces the `ME`/`MJ`/`MH1` tables and the string-compare chain in `KeyChange`
- `getKeyIndex` uses `find`; `INTONATION_NAMES`/`getIntonationName` removed
- Removed unused `raiseFreq`/`lowerFreq` and `CENT_RATIO` (their +/- buttons were removed earlier)
- Behaviour kept: notes more than ~2 octaves above A still have no name
- Golden fixtures unchanged

## Refactoring, phase 2 (domain model)

- New `acoustics.js`: immutable `Tube`, `Hole`, `Embouchure` (`WhistleEmbouchure` / `FluteEmbouchure` replace the `designType` branch), `WhistleDesign` (validated numeric input, holes indexed 0..6) and `WhistleModel.calculate(design)` returning a frozen `AcousticResult` with descriptive names (`tubeLength`, `holePositions`, `cutoffs`, …; original symbols kept in comments)
- The old stateful `Calculator` calculation (setters, getters, 1-based padded arrays) is removed; `calculator.js` now holds only the pitch utilities
- The page script builds a `WhistleDesign` from the form (text parsed to numbers in one place, `readDesign`) and reads everything from the result; the `calc` global is gone
- Fixed the comment that said hole positions are measured from the bottom end: they are measured from the acoustic top
- Tests: `acoustics.test.js` replaces the old Calculator tests; the page harness now loads scripts in `index.html` order
- Golden fixtures unchanged

## Bug fix (diagram)

- `DrawWhistle` looped to hole 8 (and `drawHoleLabels` to 10) although there are 7 holes, drawing an ellipse with NaN coordinates (an invisible junk element) on every redraw; loops now stop at `holeCount`, and the unused `B4`/`X` labels are removed
- Added diagram regression tests in `tests/ui.test.js`; golden fixtures lose only the 77 NaN ellipse calls

## Bug fixes (inch mode)

- Key change in inch mode wrote the embouchure wall height in mm into an inch field (2.3876" instead of 0.094"), giving a negative total length; it is now converted to the selected unit
- Changing tube OD/wall in inch mode (`HoleInit`) ignored the unit and rounded to 0.5, zeroing the hole diameters; it now converts to inches and rounds to 0.001" (metric rounding unchanged)
- Added `tests/ui.test.js` regression tests; golden fixtures updated for the 19 inch-mode scenarios only
- `npm run golden:update` keeps existing fixture entries that still match within tolerance

## Refactoring, phase 1 (calculator.js)

- `calculateHoleDistances()` split into named steps: `speedOfSound()`, `closedCorrectionSum()`, `effectiveLength()`, `lowestHolePosition()`, `holePosition()`, `lowerNeighbour()`; four copies of the closed-correction loop replaced by one `reduce`
- Merged the duplicated hole-1 / other-holes branches (the only difference, skipping the thumb hole, is now `lowerNeighbour()`)
- Renamed `quarterWavelength()` to `halfWavelength()` (it computes V/2f)
- Removed unused code: `Cs()`, `Co()`, unused `bore` locals, unreachable `f > 4*a` branch in `freq2Note`
- Named constants: `HOLE_COUNT`, `THUMB_HOLE`, `SEMITONES_PER_OCTAVE`, `CENTS_PER_SEMITONE`, `NOTE_NAMES`
- Branch coverage of `calculator.js` now 100%

## Refactoring, phase 0 (safety net)

- Added golden tests (`tests/golden.test.js`): 18 calculation scenarios at full precision and 78 page scenarios replayed through the real UI scripts against a fake DOM
- Added `npm run golden:update`; coverage now also reports `whistle-designer-13.js`

## Tests

- Added `tests/tube.test.js` (7 tests) and `tests/calculator.test.js` (74 tests) using Node's built-in `node:test` runner — zero dependencies
- Added `package.json` with `test` and `test:coverage` scripts
- Coverage: 100% lines / 99% branches on `calculator.js` (the one uncovered branch, `freq2Note`'s `f > 4*a`, is unreachable dead code shadowed by `f > 2*a`)
- Golden-value regression tests verified against the app's exact D-whistle configuration (ET intonation, key index 8, OD 16/wall 1)
- Documented legacy quirks in tests: inverted `centsDiff` sign at ±50¢, `freq2Note` returning `undefined` out of octave range
- Added `temperature`, `embWall`, `designType` getters to `Calculator` for symmetric setter/getter pairs

## Restructure

- Renamed `Bracker Music_files` directory to `assets`, updated all references in `index.html`
- Re-encoded original files from Windows-1252 to UTF-8, set `<meta charset="UTF-8">`
- Added missing `<div id="canvasheader">` and `<input name="diff2OptBore">` to HTML

## Architecture

- Extracted `Tube` class with immutable `outDiameter`/`wall` and `bore()` method
- Extracted `Calculator` class (`calculator.js`) with all pure calculation logic, zero DOM dependencies
- Refactored `whistle-designer-13.js` to thin DOM glue using `Calculator` instance
- Eliminated `with (form)` block from `Calculate()`

## Bug fixes

- Fixed `DrawWhistle()` immediate call bug (removed trailing `()`)
- Removed debug `alert(note7.value)`

## Cleanup

- Removed dead code in `skin.js` (`#topsearch`, `#topactions` blocks)
- Converted all `var` to `const`/`let` across both JS files

## Named constants

### Calculator class statics

| Constant | Value | Meaning |
|----------|-------|---------|
| `SOUND_SPEED_FACTOR` | 20055 | Speed of sound scaling factor |
| `ABS_ZERO_OFFSET` | 270.15 | Temperature offset to Kelvin |
| `HOLE_END_EFFECT` | 0.75 | Air column extension past hole edge |
| `CLOSED_HOLE_COEFF` | 0.25 | Closed hole correction coefficient |
| `WHISTLE_EMBOUCHURE_COEFF` | 0.3 | Whistle embouchure correction |
| `FLUTE_EMBOUCHURE_COEFF` | 11.5 | Flute embouchure correction |
| `MIDI_A4` | 57 | MIDI code for A4 (440 Hz) |
| `LOG2_INV` | 1.442741049 | 1/ln(2) for octave conversion |
| `SEMITONE_RATIO` | 1.0293 | Frequency ratio for 50 cents |
| `CENT_RATIO` | 1.00057778950655 | Frequency ratio for 1 cent |
| `OPTIMUM_BORE_COEFF` | 2620 | Optimum bore empirical coefficient |
| `OPTIMUM_BORE_EXP` | -5/6 | Optimum bore empirical exponent |

### Module-level constants

| Constant | Purpose |
|----------|---------|
| `DEFAULT_HOLE_DIAMETERS` | Default hole diameter proportions (HoleInit) |
| `DEFAULT_EMBOUCHURE_PROPS` | Default embouchure proportions (HoleInit) |
| `TUBE_CHANGE_HOLE_DIAMETERS` | Hole diameter proportions (TubeChange) |
| `TUBE_CHANGE_EMBOUCHURE_PROPS` | Embouchure proportions (TubeChange) |
| `MIDI_KEY_BASE` | 68 — first key option (F#5) |
| `BASS_FREQ_THRESHOLD` | 240 Hz |
| `LOW_FREQ_THRESHOLD` | 425 Hz |
| `MAX_CANVAS_WIDTH` | 1120 px |
| `RESPONSIVE_SCALE_FACTOR` | 0.92 |
| `MM_PER_INCH` | 25.4 |
| `HOLE_LABELS` | `['T1','Th','T2','T3','B1','B2','B3','B4','X','X']` |
| `INTONATION_NAMES` | `['Just','HB-trad','ET']` |
| `KEY_INDEX_RANGES` | Key-to-index lookup table |

## Extracted functions

### calculator.js

| Method | Purpose |
|--------|---------|
| `holeDiameterRatio(n)` | Squared ratio of hole diameter to bore |
| `quarterWavelength(freq)` | Quarter wavelength for open pipe |
| `solveQuadratic(a, b, c)` | Quadratic equation solver (smaller root) |

### whistle-designer-13.js

| Function | Purpose |
|----------|---------|
| `roundTo(value, precision)` | Round to N decimal places |
| `getUnitSystem()` | Returns `{K, R, U, unitLabel}` for current unit mode |
| `getKeyIndex(key)` | Maps key number to OD/WL array index |
| `getIntonationName(index)` | Returns intonation name string |
| `loadFormInputs(form, calc, K)` | Transfers form values to Calculator |
| `writeCentsdiff(form, calc)` | Writes cents difference results |
| `writeDiameters(form, calc, K, R)` | Writes calculated diameters |
| `writeResults(form, calc, K, R, U)` | Writes hole positions |
| `writeCutoffs(form, calc)` | Writes cutoff frequencies |
| `writeSpacings(form, calc, K, R, U)` | Writes hole spacings |
| `writeNotes(form, calc)` | Writes note names |
| `updateHeaders(form, calc)` | Updates key/canvas header text |
| `drawHoleLabels(jg, xf, df, gy, gz)` | Draws hole labels on canvas |

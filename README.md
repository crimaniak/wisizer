# Whistle & Flute Hole Designer

A browser-based tool for calculating hole positions on whistles and flutes, based on the Bracker Music acoustic model.

**Online:** https://crimaniak.github.io/wisizer/ — or open `src/index.html` from disk; both work the same.

Every push to `main` runs the tests and, when they pass, publishes the `src/` folder to GitHub Pages (`.github/workflows/pages.yml`).

## Features

- Calculates hole positions from desired frequencies
- Supports Just, Helmholtz-Barthold (HB-trad), and Equal Temperament intonation
- Metric (mm) and imperial (inch) unit systems
- Temperature-corrected speed of sound
- Visual diagram of the instrument with hole positions
- Optimum bore estimation
- Transposition via slide (cents)

## Project Structure

```
src/
  index.html              Main page
  assets/
    acoustics.js          Acoustic model: Tube, Hole, Embouchure, WhistleDesign,
                          WhistleModel.calculate() -> AcousticResult (no DOM)
    music.js              Pitch utilities and intonations (Just, HB-trad, ET)
    units.js              UnitSystem (METRIC, IMPERIAL), Temperature
    presets.js            Default tube per key, default embouchure/hole sizing
    form-adapter.js       FormAdapter: the only code that knows the form's field names
    renderer.js           WhistleRenderer (diagram layout as shapes) and SvgPainter
    session.js            FormSession: entered values saved for the tab (sessionStorage)
    app.js                App: event wiring and page flow (started on DOMContentLoaded)
    skin.js               Site skin behaviour (menus, swipes; third-party, PmWiki skin)
    tube_sizes.json       Standard tubes for the tube picker (edit this)
    common_tubing.json    Material pros and cons shown by the picker (edit this)
    tube-data.js          GENERATED from the two JSON files: npm run build:tubes
scripts/
  build-tube-data.js      Generates tube-data.js (pages opened from disk cannot fetch JSON)
tools/                    Checks of the acoustic model against a transfer-matrix model
                          (Python, and D for rdmd; not used by the page; see tools/README.md)
tests/
  acoustics.test.js       Unit tests for the acoustic model
  music.test.js           Unit tests for the pitch utilities and intonations
  units.test.js           Unit tests for unit systems and temperature
  presets.test.js         Unit tests for tube presets and sizing rules
  tube-catalog.test.js    Tube catalog, generated data freshness, tube picker
  renderer.test.js        Diagram layout and SVG painting
  legend.test.js          Label tooltips match the legend
  session.test.js         Saving and loading the entered values
  tube.test.js            Unit tests for Tube
  golden.test.js          Golden (characterization) tests: calculation + page
  ui.test.js              Behaviour tests for the page script (fake DOM)
  helpers/                Scenarios, fake-DOM page harness, comparison helpers
  fixtures/               Golden fixtures and their generator
original/                 Original source files (Windows-1252)
```

## Testing

Unit tests use Node's built-in test runner (no dependencies required).

```sh
npm test                  # run tests
npm run test:coverage     # run tests with coverage report
npm run golden:update     # regenerate golden fixtures (intended behaviour changes only)
npm run build:tubes       # regenerate tube-data.js after editing the tube JSON files
```

The golden tests replay user scenarios (every key, both unit systems, all
intonations, edits) by running the real page scripts in a Node `vm` against a
fake form built from `index.html`, and compare every visible field, header and
drawing call with `tests/fixtures/`. They must pass unchanged while refactoring;
when a change in behaviour is intended, regenerate and review the fixture diff.

The acoustic model in `src/assets/acoustics.js` is DOM-free: build an immutable
`WhistleDesign` (numbers only, lengths in mm, holes indexed 0..6 from the top)
and `WhistleModel.calculate(design)` returns an immutable `AcousticResult`.

## Accuracy of the model

The hole positions use Benade's finger-hole equations, as in Pete Kosel's
Flutomat. Checked against a transfer-matrix model with wall losses
(`tools/`), most notes come out within about ±10 cents, slightly flat; the
thumb hole is about 15–25 cents flat. The end effect factor defaults to
0.5 × bore, more than the textbook 0.31 × bore for a plain tube end, because
it also makes up for the friction at the bore wall, which the equations leave
out. Details, and the window and embouchure corrections the check does not
cover, are in [tools/README.md](tools/README.md).

## Usage

Open `src/index.html` in a browser. No server required.

## License

See original Bracker Music source for licensing terms.

# Model check tools

These scripts check the page's acoustic model (`src/assets/acoustics.js`)
against a separate, more detailed one. The page and its tests do not use
them.

```sh
node tools/export-designs.js > designs.json   # designs as the page calculates them
python3 tools/tmm_check.py designs.json       # how far each note lands from its target
python3 tools/tmm_solve.py designs.json       # where the holes would have to go instead
```

The Python scripts need `numpy` and `scipy`. The same checks are also
written in D, with only the standard library, and give the same output:

```sh
rdmd tools/tmm_check.d designs.json           # options: --tr 0.71, --lossless
rdmd tools/tmm_solve.d designs.json
```

`tmm.d` holds the model that both D scripts share; rdmd finds it next to them.
`tmm_solve.d` takes about 11 seconds for the seven designs, against about 90
for `tmm_solve.py`.

## What the page calculates

The page uses Pete Kosel's Flutomat equations, which come from A. H. Benade's
theory of finger holes:

- **Lowest hole:** the closed-form solution for a single open hole between the
  tube and the open end.
- **Every other hole:** the quadratic form of Benade's equation for a row of
  open holes, each solved against the open hole below it. The top hole is
  solved against the hole below the thumb hole, because the thumb hole is
  closed for its note.
- **Hole height:** wall + 0.75 × hole diameter.
- **Closed holes above the sounding one:** each lowers the note slightly
  (0.25 × wall × (hole/bore)²).
- **End correction:** see below.
- **Embouchure or window:** a correction fitted to measurements. The whistle
  window formula is Bracker's; the flute one is Kosel's with 11.5 instead of
  10.84. The check here does not test it.

## The check

`tmm_check.py` builds each design as a transfer-matrix model, the method that
research tools and WIDesigner use. It includes:

- friction and heat loss at the bore wall
- tone holes with published shunt and series length corrections (Dubos et al.
  1999, Nederveen 1998, Keefe 1990)
- a radiating open end (Levine & Schwinger 1948)

The window is not modelled. The script moves the top until the bottom note
(all holes closed) is in tune, as a maker trims the length, and then reports
every other note in cents.

Results with the defaults (equal temperament, 25 °C, end effect 0.5):

| design | holes 6 → 0 (bottom to top; the 6th value is the thumb hole) |
|---|---|
| High D whistle | −11 −6 0 −5 −6 −20 −4 |
| Low D whistle | −9 −6 −2 −6 −8 −16 −7 |

- **Most holes:** within about ±10 cents, slightly flat.
- **Thumb hole:** about 15–25 cents flat. The row-of-holes formula fits it
  poorly, because it sits only a few millimetres above the next hole.
- **In millimetres:** `tmm_solve.py` puts the holes 0–3 mm higher, and the
  thumb hole 2.5–4 mm higher.
- **Sensitivity:** the results move by about ±5 cents with the assumed
  radiation length of an open hole (`--tr`, 0.61 to 0.82 of its radius).

The page's numbers are a good starting point for drilling. Final tuning by
enlarging or undercutting holes is still needed.

## End effect factor

The page puts the end of the air column 0.5 × bore past the open bottom end
(field "endeff"). That is more than the textbook 0.3066 × bore (0.6133 × the
radius) for a plain tube end, which Kosel's Flutomat uses. The extra length
is deliberate:

- **Why it helps:** the Flutomat equations leave out friction at the bore
  wall. Friction lowers every note, by about 18 cents in a 13 mm bore, and the
  longer end correction makes up for it.
- **Check with 0.5:** the bottom note comes out within a few cents with the
  page's own top, and the holes within about ±10 cents.
- **Check with 0.3066:** the bottom note is 13–22 cents flat. With it tuned,
  the holes are 6–29 cents sharp (run `node tools/export-designs.js
  --end-effect 0.3066`).

The field is still worth adjusting when the distances measured on a real
instrument are all off by about the same amount. Rounded or chamfered tube
ends, for example, change the real end correction.

## References

- A. H. Benade, "On the mathematical theory of woodwind finger holes",
  JASA 32 (1960); *Fundamentals of Musical Acoustics* (1976)
- C. J. Nederveen, *Acoustical Aspects of Woodwind Instruments* (1969, 1998)
- D. H. Keefe, "Theory of the single woodwind tone hole", JASA 72 (1982);
  "Acoustical wave propagation in cylindrical ducts", JASA 75 (1984);
  "Woodwind air column models", JASA 88 (1990)
- H. Levine, J. Schwinger, "On the radiation of sound from an unflanged
  circular pipe", Phys. Rev. 73 (1948)
- V. Dubos et al., "Theory of sound propagation in a duct with a branched tube
  using modal decomposition", Acta Acustica 85 (1999)
- A. Lefebvre, G. Scavone, "Characterization of woodwind instrument toneholes
  with the finite element method", JASA 131 (2012)
- N. H. Fletcher, T. D. Rossing, *The Physics of Musical Instruments* (1998)

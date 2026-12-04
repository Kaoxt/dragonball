# West Kai Sensei portrait framing

World Games #156 now has a closer, higher portrait to fit the Sensei oval.
The existing centered composition uses `translate(-132.375 -160) scale(1.25)`
inside the unchanged portrait clip. A second clip retains the previous raster
footprint, protecting the transparent title edges and native frame.

The existing illustration and December 3 left-edge continuation remain
byte-identical assets. No drawing was regenerated. West Kai's face, smile,
both ears, monocle and chain remain visible; the hat tip naturally crops
beneath the title. The larger face and shoulders fill the available space.
The original Score card and the prior centered export were inspected for
identity and expression. This is a requested framing refinement, not a claim
of identical original camera distance.

All 19 native interface groups remain byte-identical. Both lossless WebPs
match their PNGs, and no decoded pixels outside the portrait footprint change.
The card's title, rules, deck capacity, rarity, set, number and permanent deck
ID are unchanged. The supplied CRD confirms the existing once-per-game effect.

Rebuild from the immutable December 3 source:

```sh
python3 tools/card-templates/v3/world-games-156-framing/build.py
```

`export-validation.json` records the native source, asset hashes, transform,
protected groups and independent export checks. `integration-files.json`
retains the exact previous catalog, source metadata and exports. Earlier
audits pass through `tests/helpers/pre-west-kai-framing.js` before the Fusion
revision chain; their historical evidence remains unchanged.

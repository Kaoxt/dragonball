# Dragon Ball Z Score promotional cards

The two input releases are Batch A and Batch B R02. The updated SJ1 artwork is the supplied 1680 by 2112 PNG. The reference scans, both source manifests, six painted backdrops and transparent characters, and the editable SJ1 source are retained with the masters.

Kraft K1 and King Cold K1 have distinct release keys. TR1 uses the printed title Krillin's Overhead Smack. The submitted index calls it Smash. The catalog uses the printed number GKI1 and preserves the source identifier GKI-1. The Frieza Redemption personalities keep a single figure on the supplied paint. P15 uses the Olibu backdrop specified by the handoff.

For P12, P13, P15 and P16 the original cutouts stop at the old print boundary. Separate SVG paths finish the open contours in the exposed margins behind the transparent foreground. The submitted illustration bytes are unchanged. All three landscape cards keep their full views, with 51 units of line spacing for the three rows of rules.

The source folder is `tools/card-templates/v3/score-z-78`. From a working copy of that folder, run `python3 native/build_cards.py --workers 1 65-Z-SJ1` for one card, or omit the key to build the entire set. The renderer uses Inkscape, Pillow with lossless WebP, lxml and fontTools. The illustration and the outlined lettering remain separate layers. Each image links to a file within this tree. Per-card reports in `audit` include bounds, type layout and native pixel hashes for both sizes. The two production sizes are independently rendered. No previously published card image was replaced.

`cards.json` contains the printed effects in normalized spelling, source links, rule references and modern wording. The catalog entries are in `catalog-additions.json`. The original order of all saved deck identifiers is preserved. `integration-files.json` and the compressed snapshots retain the earlier site data for historical tests.

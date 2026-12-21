# Dragon Ball Z Score promotional cards

These 50 promo fronts use the original R04 PNGs and unchanged scans. The handoff retains the input manifest, including the ten eye corrections on R4, R15–R18, CP13, CP15, CP19, CP22 and CP28. The single-figure R1–R10 backgrounds are part of the supplied illustrations. The full art is scaled proportionally. Separate SVG elements continue the background and open contours in the remaining space.

Judge K1–K5 join J1–J3. Kraft K1 and King Cold K1 retain their own URLs. The King Kai portrait identifies the Judge trio, using the supplied K2 head in the position of the original King Kai vignette. The Cell Games wreath on K4 and K5 and the Cell logos on the Androids Redemption cards come from the approved assets. The Capsule Corp cards follow the published CP31 footer. The two packs retain separate release names.

The charts preserve the 220,000 printed on Tien R1, Krillin R2's PUR of 3, the 12 rows on Cell R10 and the six King Kai Z charts. CP7 follows the Expanded six-card ruling. The scans are reference prints with some small or dark type, foil and overprinting. The submitted illustrations already resolve the covered details.

The source folder is `tools/card-templates/v3/score-z-50-r04`. From a working copy of that folder, run `python3 native/build_cards.py --workers 1 09-Z-R4` for one card, or omit the key to build the entire set. The renderer uses Inkscape, Pillow with lossless WebP, lxml and fontTools. The illustration and the outlined lettering remain separate layers. Each image links to a file within this tree. Per-card reports in `audit` include bounds, type layout and native pixel hashes for both sizes. The two production sizes are independently rendered. No previously published card image was replaced.

`cards.json` contains the printed effects in normalized spelling, source links, rule references and modern wording. The catalog entries are in `catalog-additions.json`. The original order of all saved deck identifiers is preserved. `integration-files.json` and the compressed snapshots retain the earlier site data for historical tests.

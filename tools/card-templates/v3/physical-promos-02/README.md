# Physical Promotional Cards · Batch 02

This handoff contains 50 Dragon Ball Online cards rebuilt from the corresponding Score printings. Each card has a new illustration, an editable v3 SVG master, a display image and a full-resolution download. Open `card-preview.jpg` to browse the batch.

| Promotional Cards subset | Printed numbers | Cards |
| --- | --- | ---: |
| Tuff Enuff | TF1–TF22 | 22 |
| Broly Movie Promos | BR1–BR3 and B1–B4 | 7 |
| Cooler Movie Promos | M1–M3 | 3 |
| Infogrames / Game Boy | INF1 and GB2–GB9 | 9 |
| Irwin Toys | IR3–IR8 | 6 |
| World Championships | SZ7–SZ9 | 3 |

## Import into Dragon Ball Online

1. Copy the 50 files in `display/` to `public/assets/cards/`. Copy the 50 files in `downloads/` to `public/assets/cards/downloads/`. Display images are 1060 × 1484. Downloads are 2120 × 2968. Both use lossless WebP.
2. Merge the 50 records in `catalog-import.json` into the catalog by ID. The image URLs include a version derived from each file's SHA-256. Keep records from other releases.
3. Add the six entries in `subset-collections.json` to `subsetCollections` in `public/cards/card-links.js`. Each release retains its printed numbers and card URLs. All six appear beneath **Promotional Cards** in the set directory.
4. Append the entries in `deck-code-ids.json` to the permanent list in `public/decks/code-card-ids.js` in the supplied order. If applying the handoff again, skip IDs already present. For the 10 personalities, `powerLevels` runs from zero to the highest stage for the Arena. The companion `powerStages` array follows the printed chart from top to bottom.
5. Compare the imported counts and routes against `catalog-verification.json`. It records an offline test of this batch against the captured catalog. Newer releases may have increased the starting count.

## Review and rebuild

The original Score scans are in `sources/original-printings/`. The printing index records the source URL and digest for each scan. The supplied CRD excerpts and card-specific notes accompany the editable records in `new-cards.json`. Blue Show Off (TF15) deals AT +2 stages. IR6 uses the corrected title *Saiyan Gravity Training*. SZ8 and SZ9 use their seven-star World Championships rarity.

The editable SVGs live in `native/masters/`. Keep the `native/assets/` directory alongside them so every illustration resolves. The 50 illustrations are 2066 × 1412. The eight approved footer emblems are in `native/emblems/`, including the three distinct World Championships finishes.

To regenerate the exports, install Inkscape and the Python packages in `requirements.txt`. Run `python native/build_new_cards.py` from this folder. To rebuild one card, pass its full ID from `catalog-import.json`. Rules and title lettering are outlined in the SVGs and editable from the card records with the bundled fonts.

`manifest.json` records the checksums of each original scan, illustration, editable master and final WebP. The individual reports in `audit/` include the measured title, footer and rules bounds and the results of the lossless export checks.

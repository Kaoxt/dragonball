# Physical Promotional Cards · Batch 05

This Codex handoff contains the final 26 printings on the approved 176-card physical promo checklist. Open `card-preview.jpg` to see the cards, or use `card-checklist.csv` to find an individual printing.

| Promotional Cards subset | Printed numbers in this ZIP | Count |
| --- | --- | ---: |
| Irwin Toys | IR34–IR38 | 5 |
| Cosmic Anthology | CA4–CA6, CA10–CA12, CA16–CA23, CA27–CA33 | 21 |

`checklist-coverage.json` identifies the handoff for each of the 176 approved printings using its original Score scan. Each has exactly one match across the five batches. Batch 04 already contains Cosmic Anthology CA24–CA26.

## Card files

Every printing has an editable v3 SVG in `native/masters/`, a lossless display WebP in `display/`, a double-resolution lossless WebP in `downloads/`, and a standalone PNG illustration in `native/assets/`. The source scan, artwork, master and exports are indexed by filename and SHA-256 in `manifest.json`. The vector layers use relative asset paths. Keep `native/assets/` alongside `native/masters/` when moving a master.

| Card format | Display | Full-resolution download | Standalone illustration |
| --- | --- | --- | --- |
| Portrait with an artwork window (24) | 1060 × 1484 | 2120 × 2968 | 2066 × 1412 |
| Landscape Battleground, Tree of Might (CA20) | 1484 × 1060 | 2968 × 2120 | 2902 × 968 |
| Full-art alternate Earth Dragon Ball 3 (CA27) | 1060 × 1484 | 2120 × 2968 | 1060 × 1484 |

The 25 new illustrations follow their respective Score printings. CA27 uses the approved World Games alternate Shenron artwork and corrected three-star orb. Its power and red-staff footer are the Cosmic Anthology printing's. The seven Personality cards include their original stage values, PUR and level. Dr. Willow has 11, 12 and 13 chart entries at levels 1, 2 and 3, counting zero. Each Turles level has a constant effect and a separate attack.

`sources/printing-index.json` pairs each original scan with the printed wording, final card wording, illustration source and applicable Expanded CRD notes. `sources/expanded-crd-excerpts.txt` records the relevant passages and the checksum of the supplied rules document. `sources/earth-dragon-ball-reference.json` records the approved full-art checksum and exact star geometry. Six approved footer emblems appear across the two subsets. The footer rarity is two stars throughout.

## Codex import

1. Copy the 26 display images into `public/assets/cards/` and the matching full-resolution images into `public/assets/cards/downloads/`.
2. Merge `catalog-import.json` into the card catalog by ID. Preserve each printed number, including its IR or CA prefix. For Personalities, keep `powerLevels` in ascending stage order for the Arena and `powerStages` in printed order. The image URLs carry the revisions of the files in this ZIP.
3. Merge `subset-collections.json` into `subsetCollections` in `public/cards/card-links.js`. Preserve any existing cover art and other fields. Both subsets belong under Promotional Cards.
4. Append missing IDs from `deck-code-ids.json` in their listed order to `public/decks/code-card-ids.js`. Existing deck codes depend on keeping earlier positions intact.

`catalog-verification.json` records the offline import checks against the captured site modules, both alone and with Batches 01–04 applied. All 26 public card paths resolved to their own IDs, all seven Personality charts loaded in the Arena chart function, and a second import produced the same catalog. The simulation with all five batches has 36 Irwin Toys cards and 24 Cosmic Anthology cards in these two subsets.

## Rebuild from editable sources

Install Inkscape and the packages in `requirements.txt`. From the extracted package directory, run these commands to rebuild a single card.

```sh
python -m pip install -r requirements.txt
python native/build_new_cards.py cosmic-anthology-ca20-tree-of-might
```

`new-cards.json` contains the editable card data. Run `python native/build_new_cards.py` with no arguments to rebuild all 26. Each export is checked against its native raster render and recorded in `audit/`. If content changes, refresh the hashes and image revision strings in the manifest and catalog before import.

# Physical Promotional Cards · Batch 04

This Codex handoff contains 50 cards for the Dragon Ball Online Promotional Cards page. Open `card-preview.jpg` to see all 50 or `card-checklist.csv` to look up a printing.

| Subset | Printed numbers | Cards | Footer emblem |
| --- | --- | ---: | --- |
| Movie 9 · Bojack Unbound | 15–36 | 22 | Bojack Unbound |
| Cosmic Anthology | CA24–CA26 | 3 | Cooler's Revenge |
| Irwin Toys | IR9–IR33 | 25 | Irwin Toys |

Batch 03 contains Bojack #1–14. Together the batches cover all 36 numbered Bojack cards. The next printing on the approved footer-emblem checklist is Irwin Toys IR34, Emotional Baggage. There are 26 remaining entries on that checklist after this batch.

## Files

Each card has a 1060 × 1484 lossless display WebP, a 2120 × 2968 lossless download WebP, an editable v3 SVG master and a 2066 × 1412 standalone PNG illustration. The illustrations for Excitement (IR9) and Z Warriors Band Together (IR15) were restored from photographs of the original Score printings. The other 48 are new illustrations based on their original prints. Master Roshi's Gawking Drill uses the portrait v3 Drill layout.

`new-cards.json` contains the editable card data. `sources/printing-index.json` pairs every verified printing with its scan, printed wording, applicable Expanded CRD entry, final wording and illustration provenance. The source scans are in `sources/original-printings/`. `manifest.json` records the SHA-256 digests for the scans, illustrations, SVGs and exports. `audit/` contains the per-card export and geometry checks.

## Import into Dragon Ball Online

1. Copy `display/*.webp` to `public/assets/cards/` and `downloads/*.webp` to `public/assets/cards/downloads/`.
2. Merge `catalog-import.json` into the site catalog by ID. Preserve the original printed numbers, including the CA and IR prefixes. The display and download URLs already include their image revisions.
3. Merge `subset-collections.json` into `subsetCollections` in `public/cards/card-links.js`. Keep any existing fields or cover images on those entries. The two numbered Movie 9 batches share one subset. Cosmic Anthology retains its own selector and card URLs even though these three printings use the Cooler's Revenge emblem.
4. Append missing IDs from `deck-code-ids.json` in order to `public/decks/code-card-ids.js`. Preserve existing positions. After import, compare the subset counts and routes with `catalog-verification.json`, which includes both the captured site and a simulation with Batches 01–03 applied.

Trunks' Back Bash uses the corrected Trunks hit condition. Both Zangya titles and Saiyan Clash retain their original printed names in the source records. Excitement uses the corrected Combat timing. Pose with Style and Ingrain in the Membrane preserve the limits on which discards they can replace. Releasing the Sword carries its corrected limit and banishment. Stop Fighting and Gohan's Nimbus Cloud each have a conditional one-per-deck limit recorded separately from unconditional limits.

## Rebuild a card

Install Inkscape and the Python dependencies, then run these commands in the extracted package folder.

```sh
python -m pip install -r requirements.txt
python native/build_new_cards.py irwin-toys-ir16-saiyan-clash
```

Run the same script without a card ID to rebuild all 50. The masters reference images in the adjacent `native/assets/` folder. Preserve that folder when moving an SVG. Rebuilding updates both lossless exports and the per-card audit. Update the catalog image versions and manifest if an edit changes the exported images.

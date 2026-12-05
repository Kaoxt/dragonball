# Physical Promotional Cards · Batch 03

This Codex handoff contains 50 cards for the Promotional Cards page. Each entry has a new illustration rebuilt from its original Score printing, an editable v3 SVG master, a lossless display image and a lossless full-resolution download.

| Promotional Cards subset | Printed numbers | Cards in this ZIP |
| --- | --- | ---: |
| Movie 8 · Broly: The Legendary Super Saiyan | 1–36 | 36 |
| Movie 9 · Bojack Unbound | 1–14 | 14 |

Open `card-preview.jpg` to browse all 50. The checklist preserves release order. Broly’s numbered subset has a separate set ID from the BR/B movie promos in Batch 02. The next numbered Bojack card after this handoff is #15.

## Import into Dragon Ball Online

1. Copy `display/*.webp` to `public/assets/cards/` and `downloads/*.webp` to `public/assets/cards/downloads/`. Each image URL in the catalog carries a version derived from its file’s SHA-256.
2. Merge the records from `catalog-import.json` into the site catalog by ID. Merge both keys from `subset-collections.json` into the `subsetCollections` registry in `public/cards/card-links.js`. These keys give Movie 8 and Movie 9 separate filters under Promotional Cards and retain each release’s printed numbers. The set registry’s `totalCards` is the size of the complete physical release.
3. Append the new IDs from `deck-code-ids.json` in order to the permanent list in `public/decks/code-card-ids.js`. Skip any ID already registered. Preserve existing positions.
4. Compare the resulting counts and routes against `catalog-verification.json`. It includes a test against the site snapshot and another that also applies the previous handoffs. The Arena reads `powerLevels` from zero up. The companion `powerStages` array follows the printed order from the highest stage down.

## Cards and artwork

The portrait cards have 1060 × 1484 displays and 2120 × 2968 downloads. New Vegeta and Snake Way use their respective landscape v3 masters, with 1484 × 1060 displays and 2968 × 2120 downloads. The original horizontal Trunks Personality and Krillin’s Smoothness Drill use the portrait v3 layouts for their card families. The portrait illustrations are 2066 × 1412. The landscape illustrations are 2902 × 968 to fit the wider windows.

The 50 original Score scans are in the companion download `DBZ-Physical-Promos-03-Score-Scans.zip`. Its folder tree matches this ZIP. Extract both into the same parent folder to place the scans under `sources/original-printings/`. Their URLs and SHA-256 digests are also in `sources/printing-index.json`. The main ZIP contains everything needed to import, edit and rebuild all 50 finished cards. The approved Broly and Bojack footer emblems are in `native/emblems/`. Each card’s entry in `manifest.json` lists its illustration, original scan, master SVG and both exports with SHA-256 digests.

Pure Defense carries its one-per-deck erratum. Vegeta’s Energy Detonation and Zangya use their corrected names. Their original titles remain in the printing index. Saiyan Outburst keeps Empower after the attack’s base damage and before its Tokui-Waza effect. Broly’s Energy Burst is indexed as Freestyle under the supplied Expanded CRD’s first-word rule for Named cards. Printed card categories stay independent of attack type. Broly’s Might, for example, is a Physical Combat card that performs an energy attack.

## Rebuild

With Python, Inkscape and the packages in `requirements.txt`, run from the extracted folder:

```sh
python -m pip install -r requirements.txt
python native/build_new_cards.py
```

To rebuild one card, pass its exact catalog ID as the argument. SVG masters reference the adjacent `native/assets/` folder. Keep those folders together. Rebuilding writes both lossless WebPs and the per-card audit, including their SHA-256 digests. Refresh the catalog image versions and manifest if you edit a card.

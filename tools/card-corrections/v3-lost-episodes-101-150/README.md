# Lost Episodes Saga, cards 101–150

This batch uses the approved satin Lost Episodes emblem and the GT V3 card frames. The original English prints and restored illustrations are included for future edits.

## Contents

- `cards.json` contains the 50 card records, modernized rules, source scan URLs, printed stats, and file paths.
- `display/` contains 1060 × 1484 lossless WebP card fronts. `downloads/` contains 2120 × 2968 lossless fronts.
- `native/masters/` contains the editable SVGs. Keep them next to the associated `native/art/`, `native/assets/`, and `native/fonts/` folders so relative links resolve.
- `native/art/` contains the 2066 × 1412 illustration files. They are reconstructions from the original printed art. Elements hidden by the original card frames and stat panels were redrawn.
- `print-references/` contains the 50 original English card images.
- `gt-backers.json` and `native/backers/` contain GT Backer data and vector components for #133, #136, #145, and #149.
- `audit/` contains per-card render checks and checksums. `artwork-review.json` contains the art and print review notes.
- `site/catalog-additions.json` contains the card catalog records. `site/asset-files.json` maps each image to its site path under the public directory.

## Print and rules details

Cards #101–104 are uncommon. Cards #105–150 are rare. The batch includes 13 Personalities, four GT Backers, and King Kai Sensei with a printed Sensei Deck Size of 8. The two Level 1 Pan cards have distinct powers and PUR values. Foreshadowing deals both 5 stages and 5 life cards. The updated wordings on Black Maniacal Laughter #108 and Mai, the Bold #129 follow the Expanded CRD. The English scans for #128 and #140 come from zbindr.

## Rebuilding

Use Python 3 with Pillow, fontTools, and lxml, plus Inkscape on PATH. From this folder run:

    python native/build_cards.py --workers 3
    python native/build_backers.py
    python native/build_catalog.py

To rebuild specific cards, append their three-digit codes to the first command. Run the next two commands to refresh the backer components, catalog, and asset digests. To edit rules, change the relevant record in cards.json and regenerate. Direct SVG layer edits apply to exports made from that SVG and are replaced if rebuilt from cards.json.

## Site handoff

Copy each asset to the destination in the asset map, then import the 50 catalog additions using the site's existing set import workflow. The SHA-256 values identify the asset versions included in this package.

## Set count

The Lost Episodes Saga release contains 163 playable entries, counting 154 numbered cards, six pack previews and three released set promos. The design checklist reaches 166 with three unreleased promos, P4 Rewound, P5 Trunks' Machine Capture and P6 Instant Teleportation Drill. Print changes and foil treatments count with their respective card.

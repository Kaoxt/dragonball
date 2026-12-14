# Lost Episodes Saga · Final 16 cards

This release finishes the 166-card OCG checklist. It contains four Ultra Rares (#151–154), six pack previews (Preview 1–6) and six set promos (P1–P6). P4–P6 are catalogued as unreleased Score promos. Numbered cards #1–150 are in the three earlier releases.

The sixteen V3 card fronts use the approved Lost Episodes emblem. The artwork is a cel-style reconstruction from the archived fronts. Artwork beyond the original printed crop has been redrawn. Original card images are in `print-references/`.

The package includes lossless display fronts at 1060 × 1484 in `display/`, lossless downloads at 2120 × 2968 in `downloads/`, and the individual 2066 × 1412 illustrations in `native/art/`. Editable masters, shared assets, fonts and rebuild scripts are in `native/`. Keep those folders together. The site applies its existing live foil treatment to the four Ultra Rares.

## Rules and numbering

Bulma Sensei uses a Sensei Deck Size of 4 and the Expanded CRD requirement for different discard titles. Instant Teleportation Drill is limited to one per deck under the Expanded CRD Restricted List. Trunks, Super Saiyan has PUR 10. Each of the four Personalities has seventeen printed stage rows, including zero. The preview footers retain the printed “Preview” labels. The site catalog uses PR1–PR6 for the preview URLs and P1–P6 for the promos.

## Use and verification

Use `site/catalog-additions.json` with `site/asset-files.json` for the existing catalog release process. The catalog retains the original release status of each card. `cards.json` contains editable text and stats, `rules-review.json` records the two CRD rulings, and `artwork-review.json` records the artwork checks. Each file in `audit/` reports the rendered geometry and decoded-pixel verification for both front sizes. The top-level SHA-256 list covers the included files.

To rebuild from this directory with Python, Pillow, fontTools, lxml and Inkscape, run the following commands.

    python native/build_cards.py --workers 3
    python native/build_backers.py
    python native/build_catalog.py

# The final 40 League cards

This release completes the playable seasonal League checklist. The four Dragon Ball Z cards fill the Goku and Vegeta season gaps in the 54-card Z checklist. The 36 Dragon Ball GT cards are nine per season for Shenron, Pan, Goku and Giru. Wild cards, non-playable redemption forms and duplicate foil printings are outside this checklist.

The display fronts are 1060 × 1484 lossless WebP files. The high-resolution downloads are 2120 × 2968 lossless WebP files. The editable SVG fronts live in native/masters and use the adjacent native/assets directory. Each illustration is a separate 2066 × 1412 PNG. Keep these directories together when editing. Print scans and the two applicable Expanded CRD rulings are in sources. The preview pairs each original with its new front.

To rebuild the fronts, install Inkscape, Python, Pillow, lxml and fontTools and run `python native/build_new_cards.py` from the extracted release. To rebuild an individual card, append its full ID from new-cards.json. The native SVG files already contain outlined title, number, rules and type labels.

For site integration, merge catalog-import.json by ID and copy the assets listed in site/asset-files.json. Register the two standalone League collections under Promos & Subsets. Use the game field to place the four Z cards under Promotional Cards and all 36 GT cards under GT Promotional Cards. Append missing deck-code IDs to the existing registry so current decks keep their codes.

# Dragon Ball OCG Score extras, batch 01

This release includes 50 V3 card designs. Shadow Dragon Saga contributes 37, Lost Villains contributes seven and Puppet Show contributes six. The World Games and Shadow Dragon footers use the retained OCG emblems. The six Puppet Show illustrations use regular cel colors. Piccolo PS3 uses the supplied photo for his skin, scarf, turban and background.

## Card files

Each card has a 1060 × 1484 display front in `display/` and a 2120 × 2968 lossless download in `downloads/`. The two Shadow Dragon Hi-Techs also have foil versions. Their six unprinted upper stage slots, PUR and power inherit values from an eligible backer. The fixed stages and the zero stage remain part of each card.

## Editable sources

The SVG masters in `native/masters/` use relative artwork and texture links. Keep `native/art/`, `native/assets/` and `native/fonts/` alongside the masters. The source data is in `cards.json`. Original print scans and the cropped Piccolo color reference are in `print-references/`. Per-card font, geometry and lossless export checks appear in `audit/`.

The renderer uses Python 3, Pillow, lxml, fontTools, NumPy and Inkscape. From the release directory, run `python native/build_cards.py --workers 1 PS3` to render one card, or omit the card number to render all 50. Run `python native/build_foil.py` to render both Hi-Tech finishes.

## Site handoff

`site/catalog-additions.json` contains the 50 records. `site/asset-files.json` maps the 104 regular and foil exports to website destinations with their SHA-256 hashes. Both World Games subsets retain their LV/PS numbers and subset names. Merge the listed records by ID and map the assets to their listed destinations. The 20 Shadow Dragon extras that had already been completed are outside this batch.

`checksums.sha256` covers every other file in the ZIP. The separate comparison PDF presents every original print beside its rendered OCG front.

## Puppet Show artwork revision

PS1 through PS6 have revised illustrations based on the original Score compositions. Goku’s wig colors come from the tournament animation. The supplied Piccolo photo and a second photo of the Hercule print resolve foil-darkened colors. Per-card review notes are in `artwork-review.json`. Art-only comparison measurements for both export sizes appear in `audit/puppet-revision.json`. This release includes all 50 cards.

The drawing and cel shading use the published Cell Games Saga art references listed per card in `artwork-review.json`.

## Batch illustration review

All 50 illustrations were checked against their Score prints. The full-batch pass revised 15 illustrations and retained 29 other illustrations plus the six previously corrected Puppet Show cards. Read the per-card decisions in `artwork-review.json` and the artwork-window verification in `audit/batch-artwork-review.json`. The website catalog and both export sizes use the final illustrations.

## King Cold LV1 eye correction

Matched both pale eyes, dark contours and tiny low-set pupils to the photographed Score foil card. The two exports and editable illustration use this correction. The photo reference and per-size pixel checks are listed in `audit/LV1-eye-revision.json`.

## Frieza LV2 and GT rules wording

Frieza’s eye colors follow the matching episode 195 frame at 20:53. OP36, OP37, OP43, Pre4, L0-3 and L0-5 display “Endurance 0.” Pre4 and L0-3 also display “Starburst.” The editable masters, rules records and both exports use this wording. The verification is in `audit/release-corrections.json`.

## Cell Games artwork review

Reviewed the 50 illustrations beside their Score prints. Eight revisions are included: OP37, OP43, VI17, VI20, OP39, L0-5, L0-3, LV3. The Cell Games references used include Goku Charges (P5), Vegeta’s Surprised (118) and Cell’s Instant Transmission (53). Sources in native/art, both export sizes and website asset hashes have been updated. All 42 other cards retain their prior exports. The per-card notes and image boundary checks are in artwork-review.json and audit/batch-artwork-review.json.

## OP37 print color correction

The regular artwork for Crouching Goku, Rising Monkey uses the warm yellow-gold palette of the photographed Score foil in print-references/OP37-foil-photo.jpg. The drawing and V3 layout are retained.

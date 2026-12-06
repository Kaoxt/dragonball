# Dragon Ball GT · Baby Saga #251–301

This release contains the 51 cards that follow #250. Each has an original illustration, an editable V3 SVG and two lossless WebP card images. `review/all-51-cards.jpg` shows the full batch. `review/style-comparison.jpg` pairs three new illustrations with earlier Baby Saga artwork.

| Card numbers | Cards | V3 layout |
| --- | ---: | --- |
| #251–253 | 3 | Ultra Rare Drill and Physical Combat |
| #254–277 | 24 | Starter Personalities |
| #278–301 | 24 | Hi-Tech Personalities, levels 1–3 for eight character stacks |

## Images and editable sources

| Location | Contents |
| --- | --- |
| `display/` | All 51 card fronts at 1060 × 1484 pixels |
| `downloads/` | All 51 card fronts at 2120 × 2968 pixels |
| `foil/display/` | Standalone foil fronts at 1060 × 1484 for all 3 Ultra Rares and 24 Hi-Techs |
| `native/masters/` | One SVG per card, named to match its regular WebPs |
| `native/assets/art/` | 27 illustrations at 2066 × 1412, 24 transparent Hi-Tech portraits, the corresponding silhouette eye layers and the shared painted background |
| `cards.json` | Card names, rules, fixed and inherited stats, source filenames and default backer choices |
| `site/` | Catalog entries, site asset builder, checksums and clean pixels for the dynamic Hi-Tech fields |

Extract the entire ZIP before opening a master in Inkscape. The SVGs use relative paths for the artwork, frame textures and GT saga emblem. Their lettering is outlined to preserve the design across editors. On a Hi-Tech, the painted background, large silhouette, eye highlights, foreground portrait and selected backer are independently editable SVG groups. The illustrations themselves are raster artwork.

### Rules and GT backers

Fifty powers are original Dragon Ball Online designs. General Rilldo #265 keeps the existing project wording and V3 power treatment from the Expanded CRD. Its effect is documented at lines 2625–2627 of `references/Expanded-CRD.txt`.

The standalone fronts show a legal named backer so all 17 printed stage positions can be read. The first six positions come from the selected backer. Level 2 also takes its PUR from that backer. Other stages and the displayed Card Power come from the personality. In the site data, `null` marks a field supplied by the selected backer and `0` is an actual printed stage.

| Hi-Tech numbers | Character stack | Backer used in the standalone images |
| --- | --- | --- |
| #278–280 | Baby | #12 Baby's Evil Plans |
| #281–283 | Baby Vegeta | #10 Baby Vegeta's Immobile Defense |
| #284–286 | Dr. Myuu | #126 Dr. Myuu's Destiny |
| #287–289 | General Rilldo | #205 General Rilldo's Invulnerability |
| #290–292 | Goku | #207 Goku's Brawling |
| #293–295 | Pan | #64 Pan's Anger Strike |
| #296–298 | Trunks | #95 Trunks' Flying Uppercut |
| #299–301 | Uub / Majuub | #97 Uub's Blitz |

## Site handoff

Run the following command from the extracted release folder to create the site's 102 regular and 54 foil image files and the 51 catalog additions. The regular Hi-Tech site bases have open stage and PUR positions for the site's GT renderer to fill with the player's selected backer. The foil site bases have the same open positions. The standalone foil fronts in this ZIP display the backers listed above. The generated `assets/cards/` tree uses the paths in `catalog-additions.json`. Merge those entries by card ID into the existing Baby Saga catalog and use the staged assets when publishing.

```bash
python3 site/prepare_assets.py --output ../baby-saga-staging
```

The renderer uses Python 3 with Pillow, NumPy, SciPy, lxml and fontTools, plus Inkscape on the command path. The foil finish and source fonts are included. The file `site/asset-checksums.json` records the exact files produced for this release. `audit/gt-backers.json` lists the compatible backers checked for each Hi-Tech.

### Edit and re-export one card

For a rules, PUR, fixed stage or illustration change, update that card's record in `cards.json` or replace the corresponding PNG in `native/assets/art/`. For example, these commands rebuild #301 and its standalone images. For a direct SVG-only edit, start with the second command so the edits stay in the master.

```bash
python3 native/build_cards.py 301
python3 native/render_cards.py 301
python3 site/prepare_assets.py --output ../baby-saga-staging 301
python3 native/export_foil_previews.py --site-staging ../baby-saga-staging --downloads 301
```

Omit the card number to rebuild all cards. The `--downloads` option also exports standalone 2120 × 2968 foil fronts with the selected backers. When publishing a full batch after editing individual cards, run the full site command to assemble the catalog and checksums for all 51 together.

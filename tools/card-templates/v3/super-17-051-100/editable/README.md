# Super 17 Saga · Editable sources · Cards 51–100

Extract the full ZIP before opening a master in Inkscape. Each of the 52 SVGs in `native/masters/` links to its own 2066 × 1412 artwork PNG and the shared frame materials. Titles, rules, stage numbers, level badges, rarity, footer branding, and the Super 17 Saga shield are vector elements.

| File or folder | Contents |
| --- | --- |
| `cards.json` | The source wording, powers, damage, costs and stage data for each front |
| `native/masters/` | 52 layered SVG card fronts |
| `native/assets/art/` | One full-resolution PNG illustration per front |
| `native/assets/Super-17-Saga-Emblem.svg` | Gold RR footer emblem |
| `native/backers/` | Transferable vector components for seven GT Backers |
| `native/donors/`, `native/fonts/`, `native/assets/` | Card frames, fonts and their licenses, symbols, and shared textures |
| `audit/` | Per-front geometry, stage, and export checks |
| `checklist.csv`, `rules-review.json` | Numbered checklist, print sources, and rules review |

To revise wording, edit the entry in `cards.json` and rebuild its SVG. Update the related attack fields if the damage or cost changes. For a Backer, update the transferable power as well. To revise artwork, replace the corresponding PNG plate. The black-shirt portraits use source codes `054b` and `055b`. Both members of each portrait pair should receive the same rules edits.

## Rebuild the fronts

Use Python 3 with Pillow, fontTools and lxml, plus the Inkscape command-line application. Run the following commands from the extracted folder.

```sh
python3 native/build_cards.py --workers 3
python3 native/build_backers.py
python3 native/build_catalog.py
```

The builder writes lossless WebP files to `display/` and `downloads/`. To rebuild a single card, specify the code, for example `python3 native/build_cards.py 095`. To stage a fully rebuilt batch, run `python3 site/stage_assets.py --output /path/to/staging`.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

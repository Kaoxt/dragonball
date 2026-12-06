# Super 17 Saga · Editable sources · Cards 101–150

Extract the entire ZIP before opening an SVG in Inkscape. The fronts use relative links to artwork, textures, and the GT frame assets. Each SVG keeps titles, rules, stage values, and the gold RR emblem as individual vector components. Within the masters, lettering is outlined. To edit a title or rules as text, change its entry in `cards.json` and rebuild the corresponding card.

| File or folder | Contents |
| --- | --- |
| `native/masters/` | 50 layered SVG fronts |
| `native/assets/art/` | 50 separate 2066 × 1412 PNG illustrations, named by card number |
| `cards.json` | Editable titles, power text, costs, damage, levels, and stage charts |
| `native/backers/` and `gt-backers.json` | Transferable vector powers, PUR, and six stage values for seven GT Backers |
| `native/assets/Super-17-Saga-Emblem.svg` | Gold RR footer emblem |
| `native/donors/`, `native/assets/`, and `native/fonts/` | Project frames, symbols, textures, fonts, and font licenses |
| `native/artwork-briefs.json` | Illustration direction for each numbered card |
| `audit/` | Geometry, stage, and lossless export checks for each front |
| `checklist.csv` and `rules-review.json` | Numbered checklist, printed references, and applicable rulings |

## Rebuild a card

Use Python 3 with Pillow, lxml, and fontTools, plus Inkscape on the command line. From the extracted folder, the following command rebuilds Vegeta, Combat Ready at both output sizes.

```sh
python3 native/build_cards.py 101
```

To change artwork, replace the numbered PNG in `native/assets/art/`. When editing an attack or a Backer, also update the structured damage or Backer power in the same `cards.json` record. To regenerate all output images and the import records, run the following commands.

```sh
python3 native/build_cards.py --workers 3
python3 native/build_backers.py
python3 native/build_catalog.py
```

The builder writes the 1060 × 1484 fronts to `display/` and the 2120 × 2968 fronts to `downloads/`. To prepare these for the card browser, run `python3 site/stage_assets.py --output /path/to/staging`.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

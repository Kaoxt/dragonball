# Super 17 Saga · Editable sources · Cards 1–50

Open a file in `native/masters/` in Inkscape after extracting the entire ZIP. The 51 SVG masters use relative paths to the artwork and shared materials. Titles, rules, stage values, rarity, the Super 17 Saga RR shield, and the game symbols are vector elements. Artwork plates are separate 2066 × 1412 PNGs.

| File or folder | Contents |
| --- | --- |
| `cards.json` | Source fields for all 50 cards and the alternate #1 front |
| `native/masters/` | One layered SVG per illustrated front |
| `native/assets/art/` | The 51 individual illustration plates |
| `native/art-composites/` | Artwork-only SVGs for #36 and #50 with editable one- through seven-star markings |
| `native/assets/Super-17-Saga-Emblem.svg` | The gold RR footer emblem |
| `native/backers/` | Editable component geometry for the four GT backers |
| `native/donors/`, `native/assets/`, `native/fonts/` | V3 frames, shared materials, outlined category lettering, and font files |
| `audit/` | Per-front layout checks, stage checks, rendered dimensions, and checksums |
| `checklist.csv`, `rules-review.json` | Numbered checklist, printed references, and applied rulings |

## Rebuild

Use Python 3 with Pillow, fontTools and lxml, and make the Inkscape CLI available on your path. From this folder, the following commands rebuild all fronts, backer components, and the catalog.

```sh
python3 native/build_cards.py --workers 3
python3 native/build_backers.py
python3 native/build_catalog.py
```

The builder writes both image sizes to `display/` and `downloads/`. To rebuild a single front, pass its three-digit source code, for example `python3 native/build_cards.py 031`. The second Android 17 portrait uses `001b`. To change wording, update `cards.json` and rebuild that front. To revise an illustration, replace its plate in `native/assets/art/` and rebuild. The two Dragon Ball art compositions use a clean paint layer and a separate native star layer defined in `native/production_details.py`.

For a site import after rebuilding, run `python3 site/stage_assets.py --output /path/to/staging`. The separate finished-card ZIP already contains both rendered sizes and the import records.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

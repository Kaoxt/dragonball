# Dragon Ball GT · Super 17 Saga · Cards 51–100

This Dragon Ball Online v3 release includes 50 numbered cards and 52 illustrated fronts. Android 17, Empowered (#54) and Android 17, the Redesigned (#55) each have a tan-coat and a black-shirt portrait. Both versions of each number share game data.

| Contents | Format |
| --- | --- |
| `display/` | 52 lossless WebP fronts, 1060 × 1484 |
| `downloads/` | 52 lossless WebP fronts, 2120 × 2968 |
| `checklist.csv` | 50 numbered entries with power text, costs, damage, and print references |
| `site/catalog-additions.json` | 50 card records for the site |
| `site/artwork-variants.json` | Primary and alternate portrait URLs for #54 and #55 |
| `site/asset-files.json` | Source paths, site destinations, and SHA-256 checksums |
| `rules-review.json` | Expanded CRD version and applicable rulings |
| `manifest.json` | File sizes and checksums |

The standard-size and full-size folders contain complete card fronts. The cards use original illustrations made for this edition. The seven GT Backers have editable component data in the catalog. Black Flinch, Orange Lifting Barrage, Orange Risky Attack, Red Essence Eruption Drill, and Saiyan Electric Aura Drill require their respective styles. Super Android 17’s Dark Ki and Super Android 17’s Overwhelming Assault may back Super Android 17 in any style.

Saiyan Electric Aura Drill #93 uses the revised Ascend wording. Super Android 17 #95 uses the revised energy-damage and Endurance wording. Super Android 17 and Android 17 are separate Personalities.

To stage this release for import, extract the ZIP and run this from the extracted folder.

```sh
python3 site/stage_assets.py --output /path/to/staging
```

The staging directory will contain both image sizes and the two catalog indexes. Merge the numbered entries and artwork variants with the earlier release using their card IDs.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

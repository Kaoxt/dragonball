# Dragon Ball GT · Super 17 Saga · Cards 1–50

This Dragon Ball Online v3 release contains the first 50 numbered Super 17 Saga cards. Android 17 #1 has two illustrated fronts, a tan coat and a black shirt. Both use the same card number, power, PUR, and stage chart. The numbered catalog contains one Android 17 entry.

| File or folder | Contents |
| --- | --- |
| `display/` | 51 lossless WebP fronts at 1060 × 1484 |
| `downloads/` | 51 lossless WebP fronts at 2120 × 2968 |
| `checklist.csv` | 50 numbered cards with types, costs, powers, damage, and print references |
| `site/catalog-additions.json` | 50 records in the site's card catalog format |
| `site/artwork-variants.json` | Both #1 portraits and their versioned image URLs |
| `site/asset-files.json` | File names, site destinations, and SHA-256 hashes |
| `rules-review.json` | Rules document version and the applicable card rulings |
| `manifest.json` | Checksums for the files in this ZIP |

To stage the images and both indexes for a site import, extract this ZIP, open its root folder, and run `python3 site/stage_assets.py --output /path/to/staging`. The staging directory contains `assets/cards/`, `assets/cards/downloads/`, and the two JSON indexes. The alternate image can also be opened directly in either image folder.

Orange Power Transfer #31 includes “Banish after use.” Saiyan Summoning #50 uses the corrected Ascend timing. The ruling for Hercule’s Crescent Punch is linked to #25 by its printed title. The rules document labels that entry #100.

Black Domination #7, Black Vengeful Impact #14, Blue Charged Outburst #17, and Blue Descent #18 each carry six editable backer stages, a PUR, and a transferable power in their catalog records. The separately supplied source ZIP contains the layered masters and individual illustrations.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

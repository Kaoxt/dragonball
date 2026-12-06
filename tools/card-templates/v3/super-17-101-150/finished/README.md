# Dragon Ball GT · Super 17 Saga · Cards 101–150

This Dragon Ball Online v3 batch contains 50 numbered cards, each with an original illustration and two lossless card sizes. Open the images in `downloads/` for the full-size fronts.

| File or folder | Contents |
| --- | --- |
| `downloads/` | 50 full-size WebP fronts at 2120 × 2968 |
| `display/` | 50 WebP fronts at 1060 × 1484 for the card browser |
| `checklist.csv` | Numbers, names, powers, costs, damage, and print references |
| `site/catalog-additions.json` | 50 card records, including the seven GT Backers |
| `site/asset-files.json` | Relative site paths and image checksums |
| `site/artwork-variants.json` | Alternate portrait index for this range |
| `rules-review.json` | Expanded CRD references and deck limits |
| `manifest.json` | File sizes and SHA-256 checksums |

The four Personality cards are Vegeta, Combat Ready (#101), Vegeta, Saiyan Enraged (#102), Videl, Super Hero (#103), and Super Android 17, the Completed (#146). Each includes its full 17-row power chart.

Blue Soul Alignment (#118), Orange Amazing Rescue (#125), Red Disc Toss (#134), Red Gatling Gun (#135), Saiyan Soul Explosion (#140), and Saiyan Spear (#141) back their respective Tokui-Waza. Super Android 17’s Bear Crash (#149) backs Super Android 17. Each Backer includes six ordered stage values, its PUR, and the power artwork for the GT overlay.

Flight Drill (#122) counts all Empower values on the card you shuffle back. Saiyan Excitement (#139) has the one-copy deck restriction from the Expanded CRD. Super Android 17’s Absorption (#147) has its own printed conditional deck limit.

## Stage the images for the site

From the extracted folder, run `python3 site/stage_assets.py --output /path/to/staging`. The script verifies the checksums and stages the images alongside the card and portrait indexes.

The Super 17 Saga shield uses the December 6 footer size. On a 1060 × 1484 front its visible outline is 75.52 × 72.96 units, centered at (211.75, 1409.5). The full-resolution front doubles these dimensions.

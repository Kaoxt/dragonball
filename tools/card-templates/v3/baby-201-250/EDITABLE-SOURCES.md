# Dragon Ball GT · Baby Saga #201–250

The editable-source companion covers the 50 cards from **Dr. Myuu** through **It’s the Inside That Counts**. Open any SVG in `native/masters/` with its sibling assets in place. The finished gallery and rendered images are available in **Baby-Saga-201-250.zip**. Extract both archives into the same location for the complete working directory.

| Folder or file | Contents |
| --- | --- |
| `display/` and `downloads/` | All Render output with 50 regular fronts as lossless WebP at 1060 × 1484 and 2120 × 2968 |
| `foil/display/` and `foil/downloads/` | Render output with the five Ultra Rares in the same two sizes, using a still rendering of the OCG brushed finish |
| `originals/` | 45 Unlimited Rare scans and five Flat Foil Unlimited Ultra Rare scans |
| `native/masters/` | 50 editable V3 SVG card faces with relative artwork and material paths |
| `native/assets/` | 50 illustrations at 2066 × 1412 and the approved Baby Saga emblem, GT footer and frame materials |
| `native/backers/` and `gt-backers.json` | General Rilldo’s Invulnerability and Goku’s Brawling, with character eligibility, six positional stage values, PUR and inherited power |
| `catalog.json` and `new-cards.json` | Numbered records, source links, modern rules and printed gameplay data. The latter also includes the original wording and rulings |
| `artwork-generation.json` | Illustration references, drawing prompts, dimensions and checksums |
| `audit/`, `validation.json` and `editable-sources-manifest.json` | Layout, gameplay values, render and file integrity checks |

## Gameplay and print details

- **#201–245** are Rare. **#246–250** are Ultra Rare. The six-star footer follows the approved Ultra Rare star positions.
- Nine fixed Personalities have 17 printed stage values each. The two named Backers each have six values. Goku, Golden Oozaru #206 keeps the irregular steps on his Score print. Pan #222 has PUR 9 and Majuub #244 has PUR 8.
- **Majin Buu, the Benevolent #210** deals Attack Table damage twice, once in life cards and once in stages with a +4 modifier. **Saiyan Outrage #234** costs 4 stages and uses the Attack Table for life-card damage. **Baby Vegeta #246** deals a fixed 20 stages. **Goku #249** costs 4 stages and deals a fixed 20 life cards.
- **Orange Family #216** discards the top card of the opponent’s Life Deck for each Ally you have in play. **Red Bolstered Defense #224** uses its corrected power and is banished after use. **Saiyan Supreme Mastery #239** prevents Most Powerful Personality Victory and excludes Kid Buu #122 as a Vegeta MP’s Level 2. The underlying rulings are included in `Expanded-CRD.txt`.
- **#202, #204, #211 and #212** carry their shared deck-copy limits. **Meanacing Evil #212** preserves the spelling on the card face.
- The 50 new illustrations use each original print as a visual reference. For #246–250, the downloadable Foil is a fixed lighting angle from the OCG’s brushed Ultra Rare finish. The regular fronts are the base images for a live tilt effect.

The ZIP includes the original print references, all artwork PNGs, fonts, native card masters, material mask and scripts needed for a rebuild. Use `editable-sources-manifest.json` to verify its contents.

## Rebuild

Install Python with Pillow, lxml, fontTools, numpy and scipy, plus the Inkscape command-line renderer. From the extracted directory, run these commands.

```sh
python native/build_cards.py --workers 3
python native/build_backers.py
python native/build_foil.py
python native/verify_release.py
```

The regular export is checked against a direct native PNG at each output resolution. The foil builder checks the protected rules paper, then compares the encoded WebP to the finished RGB image. The supplied mask, material and reference lighting implementation are in `native/foil/`. Original print URLs and per-card CRD references accompany the card data.

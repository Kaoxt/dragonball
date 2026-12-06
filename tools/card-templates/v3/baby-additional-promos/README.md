# Dragon Ball GT · Baby Saga additional promos

This Dragon Ball Online v3 handoff contains 22 playable promo cards associated with the Baby Saga release. Their original collector numbers are preserved.

| Group | Card numbers | Count |
| --- | --- | ---: |
| Organized Play Tournament Promos | OP1–OP16 | 16 |
| Hi-Tech Promos | HT1–HT3 | 3 |
| Video Promos | V1–V2 | 2 |
| Broly: The Second Coming | F1 | 1 |

HT3 is the Super Android 17 Level 1 prerelease award. F1 is Broly Level 2. The Golden Ticket redemption card is excluded.

## Card files

| Folder or file | Contents |
| --- | --- |
| `display/` | 22 regular fronts, 1060 × 1484 pixels |
| `downloads/` | 22 regular fronts, 2120 × 2968 pixels |
| `foil/display/` and `foil/downloads/` | Both sizes of the OCG foil finish for 12 Organized Play alt foils and the 4 Hi-Techs |
| `native/masters/` | 22 editable SVG card masters with native frame, title, category, power, stage and footer groups as applicable |
| `native/assets/art/` | 18 separate 2066 × 1412 illustrations, 4 transparent character portraits, and the shared Hi-Tech painted backdrop |
| `cards.json` | Editable card data, OCG wording, printed-source references and backer masks |
| `backed-examples/` | Three playable examples showing a Black Style deck's selected backer |
| `site/catalog-additions.json` | 22 import records for the existing Baby Saga catalog |
| `review/` | A labeled visual checklist of all 22 regular fronts |
| `manifest.json` | File sizes and SHA-256 checksums |

Every finished front is lossless WebP. Extract the complete archive before opening a master in Inkscape so its relative artwork and texture links resolve. The card lettering is outlined, with the editable wording and rebuilding fonts included. The artwork is raster illustration.

## GT Hi-Techs

HT1 Goku and HT2 Baby Vegeta are Level 5. HT3 Super Android 17 is Level 1. Each has 17 stage positions. The top six slots, PUR and power come from the selected backer. The lower ten nonzero stages and the bottom zero are printed on the personality. The regular and foil base images keep the inherited fields open for the website's GT renderer.

The three examples use the existing Black Clash (Preview 4) backer with a declared Black Style. Each example fills the same positional fields a player would get from that selection. The examples are separate from the catalog bases.

Dr. Myuu's Agony (OP1) also works as a named Dr. Myuu backer. It supplies PUR 2 and six consecutive values from 2,999,999 to 2,999,994. Broly F1 has fixed PUR 4, all 17 stages and a printed power. It uses the full-art Hi-Tech frame and plays with its own printed fields. Valese (OP10) has fixed PUR 1 and 17 stages from 16 down to 0.

## Editing and staging

Update the record in `cards.json` or replace the matching illustration in `native/assets/art/`. Rebuild a card and its two regular image sizes with the command below. Omit the card code to rebuild the batch.

```sh
python3 native/build_cards.py OP11
```

After editing OP1, rebuild its native GT backer components.

```sh
python3 native/build_backers.py
```

To create an import folder with all regular and foil site images and the catalog additions, run the following command from the extracted folder. Merge the records by their existing set and unique card IDs. The command writes a local staging tree.

```sh
python3 site/prepare_assets.py --output ../baby-promo-staging
```

Use `--rebuild-foil` to force a new render of every foil. These commands use Python 3, Inkscape, Pillow, lxml, fontTools, NumPy and SciPy.

## Reference checks

The six printed attack panels were checked separately from each card's effect. OP5 and OP16 each cost 4 stages and deal 10 life cards. OP5 has Remain 1. OP16 has Remain 2 and can be used only once per Personality. OP8 deals 8 fixed stages. OP9 costs 4 stages and deals 9 life cards. OP11 deals AT +3 stages. OP15 costs 4 stages and deals 6 life cards before Empower.

The supplied Expanded CRD was checked for number-specific changes and its Non-Combat, Endurance, Remain, Empower and attack-panel rules. OP13's one-copy limit includes the Hercule exception. OP14 is an Event that can stop either attack type. OP15 retains the order of Empower and the Drill effect. The illustrated powers use the project's modern wording and preserve these mechanics. Per-card reference links are in `cards.json`, with a summary in `references/rules-review.json`.

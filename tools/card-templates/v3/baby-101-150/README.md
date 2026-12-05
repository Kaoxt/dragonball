# Dragon Ball GT · Baby Saga #101–150

Fifty finished cards, from **Baby Gohan** through **Power Up the Most**. Open **Preview.html** to browse the cards, compare them with their original Score prints, and open individual full-size images.

| Folder or file | Contents |
| --- | --- |
| `display/` | 50 lossless WebPs at 1060 × 1484 |
| `downloads/` | 50 lossless WebPs at 2120 × 2968 |
| `originals/` | The 50 numbered Score scans used to check print data |
| `native/masters/` | Editable V3 SVG for each card |
| `native/assets/` | Artwork, frame materials, approved GT set emblem and lettering |
| `native/backers/` | Vector PUR, power and positional stage components for six named Backers |
| `catalog.json` | Card records, display and download paths, and source links |
| `new-cards.json` | Full production data, including the print transcription and attack panels |
| `gt-backers.json` | Backer eligibility, powers, stage values and native component paths |
| `audit/` | Per-card font, layout, stage and lossless export checks |

## Rules and print details

- All 17 Personalities have their fixed, printed level, PUR and 17 stage values, including zero.
- Six named Backers have six stage values each. Their Endurance applies on the playable card. Their separate overlay components supply the chosen MP with eligible power, PUR and positional stage values.
- **Blue Prepped Attack (#122)** is a Setup that performs an energy attack. **Majin Buu, the Cherub (#140)** and **Mutant Robot (#141)** deal both stage and life-card damage.
- **Hercule (#135)** includes the clarification from the supplied Expanded CRD. His Ally cannot take control during the defending portion of an opponent’s Attack Phase.
- **Black Star Dragon Balls 3 and 4 (#112–113)** use the approved Baby Saga Ultimate Shenron plate and independent black star vectors. Ball 3 uses the December 4 spacing. Ball 4 uses two offset pairs.
- **Blue Power Boost (#121)** uses the illustration isolated from a higher-resolution print. Its original ink and print texture are visible. The source and editable crop are in `native/source-art/`.
- The regular Score prints show the three-star Uncommon symbol throughout this batch, including Elder Kai (#128).

## Rebuild

Keep the package directories together. With Inkscape, Python, Pillow, lxml and fontTools installed, run these commands from the extracted package directory.

```sh
python native/build_cards.py --workers 3
python native/build_backers.py
python native/verify_release.py
```

Pass individual card numbers to the first command to rebuild a selection. The original illustrations, rules, title, stage row geometry, GT footer and rarity marks remain separate in the editable source. The lossless WebP exports are checked against their respective native PNG renders.

## References

The numbered scans and their product links are recorded in each card’s production entry. The copy of the Expanded CRD used for this batch is included as `Expanded-CRD.txt`. Illustration provenance and prompts are in `artwork-generation.json`.

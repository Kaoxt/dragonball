# Dragon Ball GT — Baby Saga 051–100

This batch contains fifty cards from Score’s Baby Saga, from Orange Blurred Movement through Wink Wink, Nudge Nudge. Each uses the V3 card frame, the approved Baby Saga emblem and the DRAGON BALL GT footer. All fifty carry the printed one-star Common rarity.

Extract the ZIP and open **Preview.html** to browse all fifty cards, compare their original scans and download individual full-resolution images.

| Folder or file | Contents |
| --- | --- |
| `display/` | 50 lossless WebP cards at 1060 × 1484 |
| `downloads/` | 50 lossless WebP cards at 2120 × 2968 |
| `native/masters/` | 50 editable SVG cards with outlined titles, rules, symbols and numbers |
| `native/assets/` | The 50 illustrations at 2066 × 1412, the approved emblem and shared template assets |
| `originals/` | 50 original Score card scans |
| `catalog.json` and `new-cards.json` | Card identities, playable categories, Endurance, printed rules, attack fields, modern wording and source links |
| `gt-backers.json` and `native/backers/` | Named eligibility, PUR, positional stages, power and native vector components for each Backer |
| `Expanded-CRD.txt` | The supplied Expanded Current Rulings Document |
| `artwork-generation.json` | The image-generation prompts, original render dimensions and artwork provenance |
| `audit/`, `validation.json` and `package-manifest.json` | Per-card layout, export pixel checks and file hashes |

## GT Backers

| Character | Card numbers |
| --- | --- |
| Pan | 64, 65 |
| Trunks | 95, 96 |
| Uub | 97, 98, 99 |

All seven are playable combat cards. Each also supplies six position-specific stage rows, its PUR and eligible power to a compatible GT Hi-Tech. The Backer files keep the printed Endurance of the playable card separate from the inherited power. There are no Hi-Tech Personality cards in this number range.

## Card powers and illustrations

Saiyan Flawless Snatch (#85) uses the Expanded CRD’s corrected Ascend timing. Red Strength Squeeze (#77) retains both damage types. Saiyan Space Nova (#90) deals AT in life cards. Uub’s Blitz (#97) banishes itself only when played from hand.

Each illustration was redrawn from its source scan. The generation record gives the original size for each drawing and its final 2066 × 1412 export. Details hidden by stage panels on the original Backers were reconstructed from the surrounding scene.

## Rebuild

Python 3, Pillow, lxml, fontTools and Inkscape are required. Run `python native/build_cards.py` from the extracted directory to rebuild the masters and both sets of WebPs. Run `python native/build_cards.py 85` to rebuild one card. Run `python native/build_backers.py` to refresh all seven sets of vector components.

The batch is prepared for site import. The included gallery opens locally.

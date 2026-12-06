# Dragon Ball GT · Baby Saga #151–200

This set runs from **Red Anticipation** through **Chi-Chi, the Grandmother**. Open **Preview.html** after extracting the ZIP to browse all 50 cards, compare each one with its original Score print, and download individual images.

| Folder or file | Contents |
| --- | --- |
| `display/` | 50 lossless card images at 1060 × 1484 |
| `downloads/` | The same 50 cards at 2120 × 2968 |
| `originals/` | All 50 numbered regular Score print scans |
| `native/masters/` | Editable V3 SVGs for every card |
| `native/assets/` | Full-size illustrations, native frame materials and the approved GT set emblem |
| `native/backers/` | Trunks Searching's artwork-independent backer fields |
| `catalog.json` and `new-cards.json` | Identifiers, image paths, original and modern rules, costs, damage, stages and print sources |
| `gt-backers.json` | Trunks backer eligibility, six positional stage values, PUR and power |
| `artwork-generation.json` | Per-card illustration references, prompts, methods and hashes |
| `audit/`, `validation.json` and `package-manifest.json` | Native layout, export and file integrity checks |

## Game details

- Cards #151–175 are Uncommon. Cards #176–200 are Rare. The five-star Rare footer follows the original GT print arrangement.
- The ten Personalities have fixed powers, levels and stage values. Baby #176 and Baby Vegeta #177 are fixed Level 4 Personalities. Trunks Searching #173 is a separate named Backer with PUR 4 and six printed stage values.
- The four Masteries use the approved pointed V3 artwork window and the Black or Blue style emblem. Black Star Dragon Balls 5–7 share the approved Baby Saga Ultimate Shenron illustration. Each Dragon Ball has its own black star arrangement.
- **Saiyan Power Deflection #165** applies its reduced Ascend cost during your next Power Up Step. The Expanded CRD names the right card and lists #185 in that entry. The original regular print identifies the card as #165.
- **Sugoro, Shapeshifter #172** carries the GT Focused Format restriction. **Black Star Dragon Ball 5 #184** uses the Combat and Non-Combat subtype clarification. **Champions of Earth #199** shares a three-copy deck limit with Confrontation.
- Red Torso Pound, Red Traverse Punch, Videl and Black Leg Drop have fixed physical stage damage. The cards with Attack Table damage retain their printed modifiers. Blue Clobber and Blue Kamehameha banish themselves on a hit.

## Rebuild

With Python, Pillow, lxml, fontTools and Inkscape installed, run from the extracted package directory.

```sh
python native/build_cards.py --workers 3
python native/build_backers.py
python native/verify_release.py
```

Pass individual card numbers to the first command to rebuild a selection. Each lossless export is verified against a PNG rendered directly from its SVG at the same resolution. The original print references and the supplied Expanded CRD are included.

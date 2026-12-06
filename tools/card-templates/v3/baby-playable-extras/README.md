# Baby Saga playable extras

This Dragon Ball Online V3 release adds 48 cards alongside the 301 numbered Baby Saga cards.

| Subset | Identifiers on the cards | Cards |
| --- | --- | ---: |
| Broly: The Second Coming | M1–M36 | 36 |
| Baby Saga promos | P1–P6 | 6 |
| Super 17 Saga previews | Preview 1–Preview 6 | 6 |

## Card images and artwork

The `display` folder contains the 1060 × 1484 card fronts. The `downloads` folder contains the 2120 × 2968 fronts. Both use lossless WebP. The `review` folder has three numbered contact sheets and a fourth sheet showing the OCG foil finish for the movie subset.

The 48 separate illustrations are 2066 × 1412 RGB PNGs in `native/assets/art`. Each editable card in `native/masters` uses relative links. Extract the whole ZIP and keep the folders together when opening a master in Inkscape. The artwork, lettering, rules, power icon, frame, emblem and numbered footer have separate groups. Personality cards also have editable stage rows, level and power-up rating.

## Editing a card

Edit `cards.json` for wording, level, stage values or numbering. Replace a card’s PNG to update its illustration. The native text builder uses the included fonts and creates outlined lettering.

From this folder, run the command below to rebuild one card and both exports. It uses Python 3, Pillow, lxml, fontTools and Inkscape on the command path.

```sh
python native/build_cards.py M18
```

To rebuild Black Clash and its six position-matched GT backer components, run both commands.

```sh
python native/build_cards.py Preview4
python native/build_backers.py
```

## Website handoff

The import records are in `site/catalog-additions.json`. They use the existing Baby Saga set, three subset names and the site's `Pre1`–`Pre6` IDs for previews. The visible card footer and `sourceNumber` retain “Preview 1” through “Preview 6”. Black Clash includes the native outlined backer components for the site's GT renderer.

Run this command to copy both sizes into the site's asset paths and generate matching catalog URLs.

```sh
python site/prepare_assets.py --output site-staging
```

For the movie cards’ OCG foil variants, add `--foil`. This writes a display and full-size foil WebP for each of M1–M36 and includes their URLs in the staged catalog. The finish uses the shared Dragon Ball Online V3 material in `native/foil`. Foil rendering also uses NumPy and SciPy.

## Gameplay and reference data

The gameplay is the Dragon Ball Online edition. All 48 cards have newly illustrated scenes. The card names, subset numbers, printed rarity, Endurance and personality stage charts were checked against the release references. Broly M11, M12, M13, M14 and M15 correspond to levels 4, 5, 2, 1 and 3. Each movie personality has eleven stage values. Preview 6 Vegeta has seventeen.

The project’s Expanded CRD supplies two damage corrections. Saiyan Doubled Kamehameha M30 adds five life cards for each current MP level. Black Clash Preview 4 deals AT +5 stages with zero base life-card damage. Its Black Style backer supplies PUR 3 and six stage values, ordered from 4,600,000 to 2,100,000.

Per-card references are recorded in `cards.json`. The subset checklists are available from [zbindr](https://zbindr.io/products/dbz-gt/sets/broly-second-coming), [DBZ Collection](https://www.dbzcollection.fr/catalogue/serie.php?id=363) and [CCGDB](https://www.ccgdb.com/dragon-ball-z-tcg/baby-saga).

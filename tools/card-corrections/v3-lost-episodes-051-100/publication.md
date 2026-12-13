# Lost Episodes Saga 51–100

These 50 cards follow #50 in the catalog and the permanent deck ID list. The directory shows 100 cards. The existing Lost Episodes cover and earlier card files stay in place.

## Source files

The original archive filename and SHA-256 are in `release.json`. To reconstruct its contents for `sha256sum --check checksums.sha256`, copy the files under `tools/card-templates/v3/lost-episodes-051-100/editable/` into a temporary folder. Add this directory’s `README.md`, `checksums.sha256`, `artwork-review.json`, `rules-review.json`, `audit/` and `site/`. Copy the 100 files under `public/` from each `destination` in `site/asset-files.json` to its original `source` path.

All 373 checksums matched. The 50 SVGs and linked illustrations matched the render records. Each WebP matched both the file and decoded RGB hashes for its size. The print comparisons covered the artwork, layout, emblem, stats and card text. The 153 eligible Backer pairings rendered at both sizes with all inherited pixels inside their slots.

## Deck and Arena details

Blue Doll Dress Up allows two copies. The Androids and Lost Episodes printings of Orange Uppercut share a one-copy limit. Both limits include the Sensei Deck. Orange Desperation Beam has a cost of two stages and variable damage. Saiyan Restraint uses the attack timing in the Expanded CRD. The five Non-Combat references are recorded in `docs/card-type-audit-2026-10-25.json`. Effects that the Arena cannot resolve automatically still need player input.

Arena uses the supplied illustrations for five additional 192 × 192 portraits. The table lists the square crop in source pixels as side length, left offset and top offset. Resize to 192 × 192 and export as lossless WebP. All remaining Personalities reuse the existing character portraits.

| Card | Portrait | Side | Left | Top |
| --- | --- | ---: | ---: | ---: |
| 052 | Zoonama | 1130 | 498 | 0 |
| 066 | Cardinal Mutchy Mutchy | 1070 | 668 | 0 |
| 067 | Dolltaki | 1170 | 518 | 0 |
| 076 and 077 | Ledgic, from #076 | 1412 | 333 | 0 |
| 099 | Son Para Para | 1150 | 290 | 0 |

Run `node --test tests/card-lost-episodes-051-100.test.js tests/card-lost-episodes-001-050.test.js tests/gt-artwork-review-49.test.js` and `python3 tools/test_card_type_references.py` on a source checkout. Historical release checks use the pre-import files in `before/` with the hashes in `integration-files.json`.

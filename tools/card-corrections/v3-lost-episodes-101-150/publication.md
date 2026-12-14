# Lost Episodes Saga 101–150

The 50 cards follow #100 in the catalog and permanent deck ID list. The GT directory keeps the existing cover and shows 150 cards. The first four additions are uncommon and the remaining 46 are rare.

## Approved source files

The archive filename and SHA-256 appear in `release.json`. All 379 checksums matched. Each of the 50 SVGs, 50 illustrations and 100 lossless WebPs matched the render records. Both sizes of every card passed the decoded RGB comparison. Print comparisons covered the art, framing, emblem, stats and text.

To reconstruct the supplied archive contents, copy `tools/card-templates/v3/lost-episodes-101-150/editable/` into a temporary directory. Add this directory’s `README.md`, `checksums.sha256`, `artwork-review.json`, `rules-review.json`, `audit/` and `site/`. Copy each WebP from its `public/` destination back to its `source` in `site/asset-files.json`. Restore the four original files by decompressing the contents of `supplied/` over the corresponding relative paths. Run `sha256sum --check checksums.sha256` in the reconstructed directory.

## GT Backers

Orange Volcano #133 supplied a 910.665-unit wide power for a 903-unit wide panel on 33 Hi-Tech cards. The editable Backer script wraps the inherited power to fit at its original type size. See `backer-133-reflow.json` for the bounds and hashes. The card fronts, original wording, PUR and stages are unchanged. All 159 compatible pairings for #133, #136, #145 and #149 rendered at both sizes with every inherited pixel inside its slot.

## Deck and Arena details

Both Level 1 Pan prints have distinct powers. #134 has PUR 4 and #135 has PUR 5. King Kai Sensei permits eight cards. Its passive reduction applies to automated opposing discard and banish effects from the discard pile or the top of the Life Deck. Damage and costs are unaffected. The one-copy limits on #105, #119 and #125 include the Sensei Deck and the earlier Cell Games printing of The Power of the Dragon. Foreshadowing deals five stages and five life cards. Black Maniacal Laughter and Mai, the Bold use the Expanded CRD clarifications in `rules-review.json`. The five card category reviews appear in `docs/card-type-audit-2026-10-25.json`. Some effects require manual resolution in Arena.

For the Don Para Para portrait, crop a 965 × 965 square at (706, 0) from the supplied #118 illustration and resize to 192 × 192 lossless WebP. The other 12 Personalities use existing portraits.

Run `node --test tests/card-lost-episodes-*.test.js tests/gt-artwork-review-49.test.js` and `python3 tools/test_card_type_references.py` in a source checkout. Historical reviews use the compressed files in `before/` and the hashes in `integration-files.json`.

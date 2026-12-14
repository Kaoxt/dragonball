# Lost Episodes Saga completion

The 166 OCG entries consist of 154 numbered cards, six previews and six set promos. P4, P5 and P6 keep their historical Unreleased status. The public paths for previews end in `pr1` through `pr6`. The printed footers say Preview 1 through Preview 6. The promos use `p1` through `p6`.

## Artwork and original files

The supplied Drive archive and hash appear in `release.json`. Its 171 checksums, 16 linked V3 masters and illustrations, 32 lossless WebPs and decoded RGB hashes passed verification. Print comparisons covered the compositions, framing, anatomy, colors, emblems, rules, cost, printed damage and stage rows.

The reviewed revisions of #153 and P5 in `v3-lost-episodes-trunks-153-p5` originate from the same two illustrations. Both retain the submitted gameplay data. Their hair corrections, six approved display and download assets, native masters and permanent deck IDs remain in place. Use that release for any edits to those two cards.

The site's two import lists here contain only the 14 additions and their 28 images. The editable source folder and rebuild script have the same scope. The original full-batch import lists, source records, review and catalog builder are under `supplied/` for comparison. The full ZIP in Drive is the source for the original `checksums.sha256`. Rebuilding the additions requires the original relative paths for the audit and rules files beside the editable folder contents. The illustrated cards retain both of their supplied lossless export sizes.

## Rules and verification

Bulma Sensei has a four-card Sensei Deck. After swaps, the seven named personalities can privately inspect the opposing Life Deck and choose up to four different titles. Dragon Balls and Starburst cards are protected. Collect Them All! and Instant Teleportation Drill each allow one copy across the Life Deck and Sensei Deck. Some printed effects still require table resolution.

Run `node --test tests/card-lost-episodes-*.test.js tests/card-surface.test.js tests/table-powers.test.js tests/gt-artwork-review-49.test.js` and `python3 tools/test_card_type_references.py` from the source checkout. The Trunks history entries now label the existing gzip snapshots. All 11 decompressed hashes matched the original records.

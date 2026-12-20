# Score promo release · OP60 R2

These 50 new cards comprise 47 GT promos and three Z Judge promos. The gallery uses the printed set or series. The GT and Z promotional directories provide additional routes to the same cards. The new deck IDs follow the last previously issued ID.

## Artwork and print references

The OP60 R2 illustration handoff contains artwork and placement files. Its original review status is retained in `source.json` for provenance. The subsequent publication request applies to this batch. The artwork bytes and window placements are unchanged. The corresponding Score prints provide the rules, powers, numbers and series marks. The included comparison notes refer to visual matches, not identical printing colors.

The editable directory is `tools/card-templates/v3/score-op60-r2`. Its `cards.json` records original and current wording, Expanded CRD references, data and source hashes. The artwork review and per-card audit files are in this directory. The GT Shadow Dragon and Lost Episodes V3 templates supply the card components. The Atari cards use the printed XII insignia. The three GT foil choices use the site's brushed finish.

## Gameplay and integration

Gohan A1 keeps his printed chart. Goku A2 inherits only the top six stages and PUR from his backer. T4 is limited to the Sensei Deck, one copy, and is banished after use. OP42 drops its printed Starburst under the CRD. OP62 retains its leading Starburst. The original Combat category in J1 and P3 includes Events, Physical Combat and Energy Combat. The catalog normalizes the three numbered Shadow Dragon promos to P1–P3.

The catalog additions, asset manifest and deck IDs correspond to `release.json`. The `before` directory and `integration-files.json` preserve the previous tracked files and their hashes. No previous card image is replaced.

To render in an isolated copy of the editable directory, use Python 3 with Pillow, lxml and fontTools plus Inkscape on PATH. Run `python3 native/build_cards.py OP60 --workers 1` for a single card or omit the card number for all 50. Keep the master SVGs and their relative artwork, font and asset paths together. Run `node --test tests/card-score-op60-r2.test.js` at the repository root for the integration checks.

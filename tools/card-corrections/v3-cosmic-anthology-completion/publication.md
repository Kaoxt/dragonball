# Cosmic Anthology completion

The supplied release fills CA1–CA3, CA7–CA9, CA13–CA15 and CA34–CA36 in the existing Cosmic Anthology subset of Promotional Cards. It preserves the earlier 24 entries and appends the twelve permanent deck codes in the supplied order.

## Sources and checks

The archive hash and editable root are recorded in `release.json`. The original `manifest.json` describes the source handoff. Its publication flag refers to the archive creation step. The publish ZIP and the editable archive agree on every shared card file. All 157 entries in `checksums.sha256` were checked before integration.

The display and download files map directly to the public paths in `site/asset-files.json`. The two sizes were decoded and checked against their native audits and SHA-256 hashes. Each native SVG matches its audit and resolves its linked artwork. The comparison PDF and original prints were used to check the poses, card framing, symbols, number, power stages, PUR and wording. The nine illustrated personalities and three returning illustrations were retained as supplied. The two new 192-pixel Arena portraits are lossless thumbnails of CA1 and CA13. Zarbon keeps his existing portrait.

For an editable rebuild, copy the editable root to a clean working directory and follow the source README. Retain the supplied fronts and compare any new render before replacing a published image. The integration history records the previous site files as gzip snapshots. The regression tests use these snapshots to read earlier releases.

## Rules and verification

The original and OCG text, printed scans and applicable Expanded CRD excerpts are recorded in `new-cards.json`. The deck builder uses the supplied Sensei Deck and Ally restrictions. Black Scout Maneuver counts both printings across both deck areas toward the non-Black limit. CA34 uses the six-anger threshold for anger advancement and lets the owner choose a direction on a successful Blue attack. Its identity is separate from the Trunks Mastery.

Arena still uses table resolution for Supreme West Kai’s even/odd defense, the conditional and delayed search on CA14, the type-matched search on CA15 and naming and searching on CA36. Use the printed effects and Expanded CRD for those choices.

The release tests cover all 36 routes, the 24 new image hashes and dimensions, the nine charts, deck code round trips, placement and copy limits. The Arena tests cover both players, Mastery errors and choices, the focused attack, the bottom-three choice, level loss, Caterpy’s damage and banishing both discard piles.

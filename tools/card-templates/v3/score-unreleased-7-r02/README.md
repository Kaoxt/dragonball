# Dragon Ball OCG | Seven unreleased promos | R02

This review package replaces the illustrations on F5, F6 and L0-9. The other four V3 fronts are unchanged. All seven masters, card IDs and rules remain identical to the first package. The two Dragon Ball Z FUNimation promos are F5 and F6. The five Dragon Ball GT League Redemption promos are L0-6 through L0-10. They carry the Lost Episodes emblem. No catalog or live-site changes are included.

The illustrations are new interpretations of the scenes in the Score scans. The first page of the comparison PDF shows the three revisions. Page 3 pairs F6 with the scan. The placement and number of the merging figures are approximate. The card-by-card notes in review.json also describe framing changes and the treatment of obscured details.

## Files

- cards.json pairs each ID and print reference with its rules, category, source illustration, editable master and exports. It records the checked Expanded CRD version and distinguishes printed stats from display text.
- artwork contains the seven 2066 × 1412 illustration PNGs. The three revised illustrations were resampled from 1517 × 1037 originals with the full artwork visible.
- native/masters contains the layered SVG fronts. Keep the adjacent assets and artwork directories in place for linked imagery. The lettering and symbols are outlined vectors.
- display and downloads contain the lossless WebP fronts at 1060 × 1484 and 2120 × 2968 respectively.
- audit records geometry, wording checks, export dimensions and hashes. R02-verification.json records the pixel comparisons against the previous release at both sizes. SHA256SUMS covers the other files in the archive.

## Editing a card

Work on a copy. Edit the rules and their line breaks together in cards.json, or replace the corresponding illustration. Run `python native/build.py F5` from the extracted folder to rebuild only that card. Omit the number to rebuild all seven. The build uses Python 3, fonttools, lxml, Pillow, Inkscape and ImageMagick 7. Font files and their licenses are in native/fonts.

Rebuilding replaces generated SVGs and exports. Retain manual SVG changes separately or move them into the relevant source component. Compare any revised card with its original scan before release. The supplied hashes and review notes cover only this revision.

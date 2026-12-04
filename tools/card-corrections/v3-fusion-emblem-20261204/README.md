# Approved Fusion Saga emblem

The user selected the shorter, thicker blade-ended rays with dark gray borders
and a larger irregular white/yellow energy ball on December 4, 2026. This release
updates all 135 Fusion Saga cards, including P1–P10, in both published lossless
resolutions. Artwork, text, frames, card numbers, rarity, routes, game values and
permanent deck IDs are unchanged.

## Native source and placement

`approved-emblem.svg` is the exact selected standalone vector. The normalized
`approved-footer.svg` has a 70-unit visible width centered at (211.75,1409.5).
The two landscape cards retain their original translation (84.8,-424).
The ray length factor is 0.86, the widened ray factor is 1.695, border ink is
`#333537` at width 1.9, and the energy core scale before normalization is 1.08.

All 135 original native masters and their linked assets were recovered from the
three source archives identified and version-pinned in `release.json`. The
reproducible native update replaces only the `saga-emblem` XML group; every other
source byte is unchanged. Run `update_native.py ORIGINAL.svg OUTPUT.svg` after
recovering the appropriate archive. Keep its `../assets` directory intact.
The manifest pins each original and revised native SHA-256 and the hash of all
bytes outside the replaced group. The archive files remain immutable history.

## Pixel preservation

Each existing display and full-resolution image was patched independently with
the difference between old and new native footer renders. The source crop was
checked against the published image before applying the delta; maximum channel
rounding was at most 3. Retaining this original rounding avoids changing any
unrelated antialiasing. Whole cards were never rerendered.

The exact native change mask, before crop and after crop are retained in `crops/`
and deduplicated by SHA-256. The manifest records full-image RGB hashes before
and after, protected-pixel hashes, image hashes, dimensions and change bounds.
Every decoded pixel outside the native logo delta is identical to the original.
All new WebP encodes are lossless and their decoded round trips were checked.

Run `python verify.py` to independently verify all 270 exports, including
reconstruction of the entire original RGB image from its small retained footer.
`--apply` reproducibly assembles the exact reviewed bytes from the pinned earlier
exports using Pillow 13.0.0 / libwebp 1.6.0; it refuses unexpected inputs and is
idempotent. It does not draw or generate artwork.

## Integration and publication

Both catalog image revision keys change. Other catalog fields and non-Fusion
records are identical. Historical release hashes remain unchanged and are read
through `tests/helpers/pre-fusion-emblem.js`; metadata snapshots in `before/`
retain the exact earlier state. New tests verify the complete set and both
current lossless sizes. The working-branch assembly job also verifies protected
pixels and checks the Fusion catalog and historical releases before committing
the reviewed images. Publication to main then runs the complete source suite,
dependency audit, CodeQL, and the existing Cloudflare
package workflow; the assembly branch itself is not a production deployment.

# Kid Buu Saga — approved smaller footer emblem

The user approved the 15% reduction preview, precise horizontal and vertical
centering, and publication on December 5, 2026. All 125 numbered cards,
promos P1–P10 and six Kid Buu Saga preview promos receive the same change
in both lossless image sizes. The six GT
previews use the separate Baby emblem and remain unchanged.

The original approved RGBA emblem has SHA-256
`fc357a74ca007049257055f0189e3afdba0bb6cf23f4de27c783637cf500f614`.
Its meaningful alpha bounds are (2,132)–(1228,1159) on a 1254-square source.
The former visible height was 96 native units. Uniform 0.85 scaling about
(211.75,1409.5) produces an 81.6-unit visible height with that same exact
horizontal and vertical center. No alpha edges, colors or artwork are redrawn.

Every existing display and download image was independently compared with its
native footer. The old/new native-render difference is applied only to the
logo's changed pixels, retaining existing raster rounding (at most 3 channel
values). Every pixel outside that precise delta remains identical. The current
#59 title, #3/#33/#93 stars, artwork, contours, text, rarity and numbers remain
unchanged. Each WebP has an exact decoded lossless round trip.

`release.json` records 141 cards, 282 exports, original/current image hashes,
decoded RGB hashes, native hashes, preserved-source-byte hashes and crops.
The independently retained before/after crops and native masks are deduplicated
in `crops/`. `verify.py` reconstructs each entire original decoded image from
the final file and its tiny original footer; it independently verifies all
protected pixels. `--apply` reproduces the exact reviewed lossless export with
Pillow 13.0.0/libwebp 1.6.0 and refuses any unknown input revision.

`update_native.py ORIGINAL.svg OUTPUT.svg` reproduces the byte-preserving native
change once and is idempotent. Original sources are the three version-pinned
Kid Buu archives and the physical-promos archive, except the four subsequent title/star source paths identified
per card. Keep their relative raster dependencies unchanged. `native-groups/`
retains the exact revised groups; archived original artwork stays immutable.

Historical hashes remain unchanged through `tests/helpers/pre-kid-buu-logo.js`.
Only the eight exact earlier Git image blobs needed by existing title/star
revision readers are duplicated in the historical path; other image hashes
use the verified before/after mapping. The catalog changes only image cache
revisions. Full release checks and the normal Cloudflare package workflow
remain required before production publication.

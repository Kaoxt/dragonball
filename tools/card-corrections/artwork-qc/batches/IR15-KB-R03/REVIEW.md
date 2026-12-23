# Z Warriors Band Together

Irwin Toys IR15 · Dragon Ball Z · Freestyle Setup · two-star promo

## Artwork review

R03 follows the Kid Buu Saga illustrations. The drawing retains the five fighters and the perspective of the original promo. The revised scene uses amber hair shadows, bright edges, more detailed faces and hands, deep blue fabric and a blue-white burst. Fine details obscured in the original print are interpretive. The card frame and rules retain their existing appearance.

The illustration is a layered SVG. Each fighter has a separate editable group. Goku’s expression incorporates a masked, mirrored section of the existing Kid Buu Saga P4 artwork, fitted to this angle with new ink and shadow shapes. The blue-white burst and reflected light are embedded raster layers. The SVG is self-contained. The optional source in artwork/layers regenerates it with Node.js and sharp. Run `node burst.cjs` and then `node ink.cjs` from that folder if rebuilding after a layer change.

## Kid Buu Saga references

- /assets/cards/downloads/kid-buu-050-goku-s-setup-strike.webp?v=4d2af378c903
- /assets/cards/downloads/kid-buu-p4-goku-s-hurdle-blast.webp?v=0db707232f65
- /assets/cards/kid-buu-080-saiyan-desperation.webp?v=c948e401f3ef
- /assets/cards/kid-buu-088-vegeta-s-temper.webp?v=af1e71aa4bf2
- /assets/cards/kid-buu-125-piccolo-sensei.webp?v=da2762ed9e65
- /assets/cards/downloads/kid-buu-pre4-super-saiyan-setup.webp?v=a12c694c5cec
- /assets/cards/downloads/kid-buu-030-stupendous-strike.webp?v=70a1d59a5dba

## Data and exports

The original printing sets a one-card deck limit and a Heroes-only restriction. Its discard recovery is capped at the lesser of five or the number of Allies in play. The supplied Expanded CRD contains no separate IR15 entry. Existing OCG wording, rulings, rarity, logo, card number and deck identity are unchanged.

Both card sizes use the retained V3 master and four original frame assets. The native SVG and the protected pixels of each prior WebP are unchanged. Each replacement is confined to the inside of the artwork rails with the Freestyle glyph excluded. The PNG patches use alpha as a binary mask. The full-size mask PNGs use white for replaced areas. The native text and fixed category geometry passed the layout check. See verification.json for independent dimensions, pixel counts and hashes.

## Files

- artwork/IR15-Artwork.svg is the editable illustration. Its 2066 × 1412 render is linked from the native card master in native/masters. Keep the adjacent assets folder in place.
- display and downloads contain the finished lossless WebPs. before contains the previous site files. source holds the original printing and pinned source paths.
- The two image revisions in catalog-edits.json are the only catalog changes.
- To prepare a separate repository overlay, run `node prepare-release.cjs CLEAN_REPO NEW_OUTPUT_DIRECTORY SOURCE_COMMIT`. Review the output against the same checkout and run the repository’s artwork audit after integration. The helper creates a new local directory and has no deployment step.

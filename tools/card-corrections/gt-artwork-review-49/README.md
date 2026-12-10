# Dragon Ball GT artwork corrections
     
49 existing cards across Baby Saga, Super 17 Saga and Shadow Dragon Saga. The handoff contains 43 illustration revisions, five foil-only adjustments, and the corrected star layer on Super 17 #36. It includes 104 lossless WebP exports in display and download sizes.

## Apply to the existing catalog

1. Read `site/catalog-image-patch.json`. Identify the existing card by its exact ID. If the baseline is an archived release, incorporate that approved parent release before applying its correction.
2. Check the currently installed asset against the recorded old SHA-256, or recognize the new digest on a repeat run. Reconcile any newer artwork before replacing it.
3. Copy each file in `site/asset-files.json` to its existing asset store using its listed destination. Verify the new file digest. Update only the named image fields with their versioned URLs. The catalog snapshot in `site/catalog-additions.json` is supplied for projects that use the existing batch importer. Preserve newer rules, names and unrelated metadata.
4. Run the project's batch audit for these 49 IDs. Check the regular/foil switch where present and both image sizes before release.

## Editable materials

Native SVG card masters reference relative artwork and template assets. Keep the native directory together. The card UI is vector. Art sources include raster illustrations and layered or traced restorations. The Hi-Tech cutout retains transparency. For the plain backgrounds with a separate tonal pass, the background masks, palette adjustments and broad tone plate are in `native/backgrounds/`. The five foil-only edits are described in `native/foil-face-masks.json`. Their parameters mix regular and foil art inside the named ellipses; the amount tapers smoothly toward each edge.

The artwork follows the individual Score print. Plain or abstract backgrounds use broad tonal transitions in the printed palette. Existing scenery and motion effects retain the composition of their print. Painted GT Hi-Tech splatters follow their approved card-specific design. The verification record includes both sizes, original print references, before/after digests, changed bounds and outside-mask checks. Use the supplied WebPs as the finished exports. They retain the reviewed fronts' original pixels outside each edit.

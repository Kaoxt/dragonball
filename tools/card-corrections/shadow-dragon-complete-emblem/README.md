# Shadow Dragon Saga set emblem and current GT publishing batch

Publish from this release for the complete Shadow Dragon set and the current GT corrections. The union is 333 card IDs: all 300 Shadow Dragon cards (1–292 and VI1–VI8) and 33 additional GT cards. It includes all 61 cards in the current correction handoff, with 28 Shadow Dragon cards counted once. Every latest GT front is carried forward byte for byte.

## Publish

1. Copy public/ over the matching paths in the site checkout.
2. Match site/catalog-image-patch.json by exact card ID. Merge the image fields into the active catalog. For an absent ID, add its full entry from site/catalog-records-if-missing.json. Preserve game data on existing records.
3. Verify the output SHA-256 digests in site/export-audit.json for this batch. Check the numbered set and Villain Invasion entries and both available finishes and sizes. Use the established site publication and deployment checks.

## Set emblem and native artwork

The one-star brushed-satin emblem is in emblems/Shadow-Dragon-Saga-Emblem.png. Its visible center is (211.75, 1409.5) on a 1060 × 1484 front and its painted height is 73.88 pixels. Double those measurements on a 2120 × 2968 download. review/footer-placement.json gives the exact native coordinates.

The 28 Shadow Dragon cards from the current handoff already have this exact emblem in all 106 exports. Their latest agreed artwork and framing take precedence, including the approved #272 and #273. The remaining 272 fronts match the full-set artwork review. review/Included-cards.csv lists every card and site/export-audit.json links its native front. The all-set native overlay under editable/set-emblem/ uses the matching original project layers for prior batches. The 61 current cards include their linked artwork and components.

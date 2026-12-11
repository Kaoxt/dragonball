# Dragon Ball GT | Complete Hi-Tech and artwork corrections

This standalone handoff contains 61 distinct cards and 228 finished WebP files. It combines all 52 reviewed GT Hi-Techs with the latest 16-card artwork correction batch. Seven cards appear in both groups and each uses its latest approved edition.

## Included cards

- Baby Saga contributes all 28 Hi-Techs, including #278–301, HT1–HT3 and F1.
- Shadow Dragon Saga contributes all 24 Hi-Techs, #269–292. #272 uses the exact four exports from its approved ink-background release.
- Nine additional cards are included from Baby Saga, Super 17 Saga and Shadow Dragon Saga. Super 17 P5 has the approved lighter blue gi and lighter skin. Shadow Dragon #273 has the revised plum gi, original yellow aura and approved 19% pullback.
- The revised portraits for Baby #290 and #291 and the framing fixes for Shadow Dragon #275 and #288 are included. The card-by-card inventory is in review/Included-cards.csv.

## Apply in the site repository

1. Copy public/assets/cards/ to the same paths in the site repository.
2. Merge the image fields in site/catalog-image-patch.json into public/cards/catalog.js by exact card ID. For an absent ID, add its matching complete record from site/catalog-records-if-missing.json. Keep existing gameplay fields on records already present.
3. Run the site’s batch audit for these 61 IDs. Verify regular and available foil routes at both sizes. Display fronts are 1060 × 1484 and downloads are 2120 × 2968.
4. site/export-audit.json contains the exact asset paths, SHA-256 digests and editable front for each card. The SVG masters use their original relative image references. Review PDFs cover the 16-card artwork pass and the four portrait corrections.

The image assets are copied directly from their verified source releases. The combined ZIP supersedes the earlier GT Hi-Tech and 16-card correction handoffs for the card IDs listed here.

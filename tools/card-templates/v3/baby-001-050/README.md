# Dragon Ball GT — Baby Saga, cards 001–050

This batch uses the v3 card frames, the approved Baby Saga emblem, and the **DRAGON BALL GT** footer. It contains cards 1–9 (Fixed) and 10–50 (Common), including seven backers and Black Star Dragon Balls 1–2.

Open **Preview.html** after extracting the ZIP to compare each original scan with its new card. Tap the new image for the full-resolution download.

- `display/`: 1060 × 1484 lossless WebP previews.
- `downloads/`: 2120 × 2968 lossless WebP cards.
- `native/masters/`: editable SVG masters with outlined native typography and linked illustration assets.
- `native/assets/`: retained illustration and template assets, including the approved emblem.
- `native/fonts/`, `native/scripts/`, `native/build_new_cards.py`: reproducible composition tools and font licenses.
- `new-cards.json`: complete working data, modern wording, historical OCR, source scans, and CRD provenance.
- `catalog.json`: image paths and current card categories for importing this batch.
- `gt-backers.json`: seven verified backers, including PUR, six ordered stage values, attack data, effects, and named-character restrictions.
- `originals/`: the 50 original source scans, retained separately from new card art.
- `validation.json` and `audit/`: layout, identity, and lossless-export verification.

The illustrations are new source-guided recreations; the original scans remain the authority for the printed game data. Native illustration dimensions are recorded in `artwork-generation.json`. Most illustrations were generated at approximately 1517 × 1037 and are placed into the 2066 × 1412 artwork area of the full-resolution card; they are not described as native 2066 × 1412 artwork. Typography, icons, borders, stage values, and black Dragon Ball stars remain vector elements.

The Black Star Dragon Balls retain the shared full-art layout, use black stars, and feature a new Ultimate Shenron illustration. Their Freestyle classification is deliberate: the word “Black” in their titles does not make them Black Style cards.

## Hi-Techs and backers

There are no Hi-Tech personality cards in this first-50 batch. Backers are still playable cards of their printed type; their six rows are not a Main Personality's complete stage track.

For later GT Hi-Tech cards, use **one compatible backer for the entire MP stack**. Fill only fields verified to be transparent on each original Hi-Tech. Preserve printed values, including zero. Copy the top six stage values by their original corresponding positions, never by sorting them. Named and styled restrictions must match the selected MP and Tokui-Waza. Keep the backer choice separate from Life Deck size and preserve it through deck saving, sharing, and Arena snapshots.

Render the resolved Hi-Tech image on demand from its base card and selected backer. Do not create thousands of permanent catalog combinations. See `GT-Hi-Tech-Backer-Handoff.md` for the retained production contract and this batch's backer mapping.

This package contains card assets and data. No website deployment or Hi-Tech/Arena software implementation is included in this creation task.

## Rebuild

Requires Python 3, Inkscape, Pillow, lxml, and fontTools. From the extracted package:

```sh
python3 native/create_data.py
python3 native/build_new_cards.py
python3 native/finish_package.py
```

Use `python3 native/build_new_cards.py 10 11 12` to rebuild selected card numbers. The builder writes intermediate PNGs locally for decoded-pixel comparison with lossless downloads; duplicate PNG exports are omitted from the combined ZIP.

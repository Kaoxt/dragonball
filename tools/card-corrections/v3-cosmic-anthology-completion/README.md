# Cosmic Anthology · final 12 cards

This release completes the original Score checklist through CA36. The 12 new fronts are CA1–CA3, CA7–CA9, CA13–CA15 and CA34–CA36. The other 24 were present in the catalog at verification.

## Card sources

The original prints are in `sources/original-printings`. Art-only PNGs and editable SVG masters are in `native/assets` and `native/masters`. Nine new illustrations follow the original personality poses with the Cell Games linework and cel-shading reference. The three reprints reuse the corresponding published artwork for Trunks Saga 149 and 121 and Androids Saga 98.

`new-cards.json` records the printed wording, OCG wording, power stages, PUR, source and relevant Expanded CRD text. Supreme West Kai has ten, eleven and twelve Z ratings above zero across her three levels. The CRD classifies Caterpy as a Hero and Celestial Fighter. CA34 can raise or lower the opponent’s anger and its six-anger threshold applies to leveling by anger. CA35 carries the Sensei Deck restriction. CA36 uses the Freestyle treatment and has a two-copy limit unless the player declared a Black Tokui-Waza.

## Site handoff

Merge `catalog-import.json` by card ID into Cosmic Anthology. `site/asset-files.json` maps all 24 lossless WebP exports to the site asset destinations. Display fronts are 1060 × 1484 and download fronts are 2120 × 2968. The twelve card definitions, original scans, native SVGs and art are supplied for future edits.

To rebuild the cards, install Inkscape and the Python dependencies in requirements.txt, then run `python native/build_new_cards.py` from the extracted directory. Checksums cover all delivered files except the checksum list itself.

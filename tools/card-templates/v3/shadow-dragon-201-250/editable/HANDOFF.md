# Shadow Dragon Saga 201–250

This batch adds 50 Dragon Ball GT cards to the V3 catalog. The eight Ultra Rares, 237–244, include regular and brushed foil finishes. Each finish includes a 1060 × 1484 display image and a 2120 × 2968 lossless download.

## Site integration

Merge the 50 rows from site/catalog-additions.json into the existing catalog by card ID. Copy the files under public/ to their matching repository paths using site/asset-files.json. Preserve other catalog rows and existing assets. The eight foil rows contain foilImage and foilDownloadImage. The five GT backer rows include native components for play. Check changed IDs and destination hashes when staging the batch.

## Illustrations and print records

48 cards have new cel-shaded redraws. Universe Spirit Bomb (244) retains its original Score illustration. Goku, the Champion (249) retains its complete printed portrait on a dark field. Scan resolution is visible on both. The source URLs are recorded in artwork-review.json. The print comparison shows the regular side for each card. Rules and card-specific Expanded CRD clarifications are in rules-review.json.

## Editable companion

Unzip the editable sources and keep their directory layout together. Open an SVG in native/masters/ to edit its layers. The card text is outlined and the source wording, stages and layout inputs are in cards.json. Each illustration is in native/art/ and original print references are in print-references/.

To regenerate from the editable folder with Python 3 and Inkscape on PATH, install Pillow, lxml, fonttools, numpy and scipy. Run python native/build_cards.py, then python native/build_backers.py, python native/build_foil.py and python native/create_catalog.py.

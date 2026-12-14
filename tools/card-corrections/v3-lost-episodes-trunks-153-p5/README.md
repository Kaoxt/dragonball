# Lost Episodes Saga — Trunks artwork corrections

The two records in cards.json are #153 Trunks, Super Saiyan and P5 Trunks’ Machine Capture. P5 is a historically unreleased Score promo included in the OCG set. The native illustrations and regular card fronts have updated cel shadows and ink inside the hair. The projection checks in repair/verification.json compare both regular export sizes with the previous final batch. The original art, masks, registered patches and original regular exports are in repair/. Native masters, shared dependencies, card data, source prints, refreshed export checks and both brushed foil sizes for #153 are included.

Run native/build_cards.py, native/build_foil.py and native/build_catalog.py from this directory to rebuild the two cards and site import records. Python 3, Pillow, NumPy, SciPy, fontTools, lxml and Inkscape are required. Site destinations and SHA-256 checksums appear in site/asset-files.json.

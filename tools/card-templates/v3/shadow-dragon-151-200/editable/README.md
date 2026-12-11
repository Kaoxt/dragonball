# Shadow Dragon Saga 151–200 editable sources

Open an SVG in native/masters with the adjacent assets and art folders in place. Each card has native title, rules, footer and family components. The full artwork for each master is in native/art. Original Score cards for comparison are in print-references.

With Python 3, Pillow, lxml, fontTools and Inkscape, run python native/build_cards.py from the extracted folder. Individual numbers can be supplied to rebuild selected cards. This writes display and downloads plus the export checks in audit. Next run python native/build_backers.py and python native/create_catalog.py to regenerate the catalog and image list.

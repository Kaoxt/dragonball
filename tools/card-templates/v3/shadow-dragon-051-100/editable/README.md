# Shadow Dragon Saga 051–100 editable sources

Each native SVG in native/masters uses the neighboring art, assets and font resources. The separate 2066 × 1412 illustration and the two original print references are keyed by the three-digit number. cards.json retains the original power, CRD correction, OCG wording, attack panel, Endurance and backer information.

Install Inkscape and Python with Pillow, lxml and fontTools. Run python3 native/build_cards.py --workers 2 from the extracted directory. To update a single front, add its three-digit number. Run python3 native/build_backers.py and python3 native/create_catalog.py after building the front pairs.

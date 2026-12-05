# Cards set directory

`/cards/` now opens a responsive set directory. The first three sets use the
approved Saiyan, Frieza and Trunks illustrations from December 4. Other sets
retain their existing logos until their cover art is ready.

The search form searches the complete catalog at `/cards/all/?query=...`.
Browse all cards opens that same browser without a filter. Existing set, promo
and card URLs retain their identity; legacy root filter URLs redirect to the
all-card browser with their query parameters intact. The Worker renders the
set links and search form before browser JavaScript runs.

Banner derivatives preserve the complete original composition without cropping
or redrawing. Responsive WebP images are 424 and 848 pixels wide, quality 92;
the three smaller images total 242 KB. Approved source and published derivative
hashes are recorded in `banners.json`. Original PNGs remain in the approved
artwork collection.

`integration-files.json` and `before/` preserve the prior UI and test bytes.
The historical artwork audit reader follows this new revision before reading
older releases; their audit records and image files remain unchanged.

Validation: Node card-browser, card-pages and current sharing-metadata tests;
Playwright set navigation, global search, refresh/history and mobile overflow
checks at 320, 390, 768 and 1280 pixels, plus server-rendered navigation with
JavaScript disabled. Existing card filter/history tests also cover the new
all-card route.

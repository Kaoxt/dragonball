# Score extras with the gold OP37 illustration

The supplied Score-50-OP37-Gold archive adds 37 Shadow Dragon Saga and 13 World Games Saga cards. The latter retain the Lost Villains and Puppet Show categories and LV and PS numbers. The six Lost Episodes previews retain their Shadow Dragon distribution and Pre numbers. Each card is also listed in Promotional Cards. All 50 card IDs and compact deck code positions are appended. Previous GT artwork and the Lost Episodes cover stay in place.

## Source and verification

Use the archive hash in `release.json` and the supplied file checksums in `checksums.sha256`. Copy the contents of `tools/card-templates/v3/score-50-op37-gold/editable/` to an empty working directory. Add `README.md`, `rules-review.json`, `artwork-review.json`, `checksums.sha256`, `site/`, `audit/` and `foil/finish-audit.json` from this directory. For every row in `site/asset-files.json`, copy the file under `public/` at the destination back to its source path. Run `sha256sum -c checksums.sha256` there before rebuilding. The supplied README covers single-card and full rendering. The foil renderer also imports SciPy.

The print comparison covers all 50 designs, including the revised Puppet Show artwork, LV1 and LV2 eye colors, and the photographed gold palette for OP37. All display and download WebPs match their SHA-256 digests and decoded RGB checks at 1060 × 1484 and 2120 × 2968. The two static foil pairs remain available by URL. Interactive foil viewing and downloads follow the shared site controls.

The supplied OCG images, editable data and website records agree. Two differences from the historic reference scans are recorded for review. King Cold, the Tyrant (VI12) uses PUR 6 in the supplied OCG edition and 7 on the Score print. Omega Shenron (HT5) uses the supplied OCG fixed stages from 14,798,000 to 11,000,000 above zero, which differ from the reference scan. The site keeps the OCG version throughout, including the Arena.

## Play checks

The two Hi-Techs use six inherited stage rows, an inherited PUR and an inherited power. Zero and the ten fixed positive rows remain printed. The Chromium checks in `backer-checks.json` record every eligible Backer at both resolutions. The isolated overlay was drawn on transparency and each inherited rectangle checked for visible ink. No ink fell outside those rectangles. Zarbon's 192 × 192 lossless Arena thumbnail uses the supplied VI25 illustration, with a square of side 910 starting at (565,0).

Grand Kai Sensei provides an optional defense once per Combat. The two-stage prevention takes effect before overflow. Both attacking seats, the usage limit and Focused attacks are covered in `tests/table-powers.test.js`. LV3 and PS6 use the combined Setup and Drill family per the Expanded CRD. The regular Arena effect audit identifies complex printed effects that still require table resolution. The release test covers shared links, deck codes, printed limits, attack panels, defenses, GT Backers, portraits and all 104 export hashes.

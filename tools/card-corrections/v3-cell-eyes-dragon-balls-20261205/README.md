# Cell Hi-Tech eye backgrounds and Dragon Ball star placement

The source archive is `Cell-Hi-Tech-and-Dragon-Ball-Updated-Images.zip`. Its SHA-256 is `ed2c1571a1a24f3d4471283f47772d5f945dad8c40f770ce76b0b3cda5055f2b`. The original handoff manifest lists all 27 card IDs, their 54 image URLs and their before and after checksums. `source-checksums.json` retains the archive's checksums.

The ten Cell Saga Hi-Tech masters and their protected foreground masks are in `tools/card-corrections/v3-cell-hi-tech-eyes-20261204/`. The original Hi-Tech images retain their previous filenames. Each updated image has the `-eye-background` suffix.

The 17 Dragon Balls use the portable masters in `native-source/dragon-balls/masters/`. Their linked assets are in the adjacent `assets/` directory. `exact-native/` holds the corrected masters with their original paths. The star placement verifier reverses each native edit, checks each star center and compares the two export sizes with their original pixels. `before/public/assets/cards/` holds the exact superseded WebPs. The normalized positions for future three-, five- and six-star left orbs are in `audit/dragon-balls/star_layout.py`.

Run the protected-pixel checks from the repository root.

```sh
python tools/card-corrections/v3-cell-hi-tech-eyes-20261204/verify.py
revision=tools/card-corrections/v3-cell-eyes-dragon-balls-20261205
python "$revision/audit/dragon-balls/verify_star_corrections.py" --repo "$revision/before" --bundle "$revision" --updated-root .
```

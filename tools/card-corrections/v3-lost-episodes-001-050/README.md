# Publishing Lost Episodes Saga 1–50

The handoff notes below use the original ZIP paths. In the repository, `cards.json`, `gt-backers.json`, `native/` and `print-references/` live under `tools/card-templates/v3/lost-episodes-001-050/editable/`. Reviews and site records live here. Find the 100 exact lossless exports under `public/` at the destinations in `site/asset-files.json`.

The original archive digest is in `release.json`. To reconstruct its contents, copy the editable tree and the review and site files into a temporary directory. Copy each public export to its `source` path. Restore the original README from `supplied/README.md.gz` and the four original Backer-related files from the remaining matching paths under `supplied/` before checking `checksums.sha256`.

For the current website build, keep the integrated versions of those four files. Backer #10 uses five reflowed lines at native size with 58-unit baseline spacing to fit the narrowest Hi-Tech power panel. Its original print, gameplay text, stage values, PUR and both card images are unchanged. See `backer-010-reflow.json`. The other five Backers retain their supplied native components.

The six broad Non-Combat references are documented in `docs/card-type-audit-2026-10-25.json`. Run `node --test tests/card-lost-episodes-001-050.test.js` to check the release and all compatible Backer combinations. Earlier release audits start with `tests/helpers/pre-lost-episodes-001-050.js` before the Hi-Tech paint history.

---

# Lost Episodes Saga, cards 1–50

This batch uses the approved satin Lost Episodes emblem and the GT V3 card frames. The original English prints and restored illustrations are included for future edits.

## Contents

- `cards.json` contains the 50 card records, modernized rules, source scan URLs, printed stats, and file paths.
- `display/` contains 1060 × 1484 lossless WebP card fronts. `downloads/` contains 2120 × 2968 lossless fronts.
- `native/masters/` contains the editable SVGs. Keep them next to the associated `native/art/`, `native/assets/`, and `native/fonts/` folders so relative links resolve.
- `native/art/` contains the 2066 × 1412 illustration files. They are reconstructions from the original printed art. Elements hidden by the original card frames and stat panels were redrawn.
- `print-references/` contains the 50 original English card images.
- `gt-backers.json` and `native/backers/` contain GT Backer data and vector components for #10, #24, #34, #35, #38, and #46.
- `audit/` contains per-card render checks and checksums. `artwork-review.json` contains the art and print review notes.
- `site/catalog-additions.json` contains the card catalog records. `site/asset-files.json` maps each image to its site path under the public directory.

## Rebuilding

Use Python 3 with Pillow, fontTools, and lxml, plus Inkscape on PATH. From this folder run:

    python native/build_cards.py --workers 3
    python native/build_backers.py
    python native/build_catalog.py

To rebuild specific cards, append their three-digit codes to the first command. Run the next two commands to refresh the backer components, catalog, and asset digests. To edit rules, change the relevant record in cards.json and regenerate. Direct SVG layer edits apply to exports made from that SVG and are replaced if rebuilt from cards.json.

## Site handoff

Copy each asset to the destination in the asset map, then import the 50 catalog additions using the site's existing set import workflow. The SHA-256 values identify the asset versions included in this package.

## Set count

The Lost Episodes Saga release contains 163 playable entries, counting 154 numbered cards, six pack previews and three released set promos. The design checklist reaches 166 with three unreleased promos, P4 Rewound, P5 Trunks' Machine Capture and P6 Instant Teleportation Drill. Print changes and foil treatments count with their respective card.

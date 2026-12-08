# Reviewed GT Baby Batch 03

The user authorized publication after validation. This integrates 47 ready cards
from the supplied 50-card review and preserves all 104 approved regular/foil
exports at both resolutions. Cards 249, 266 and 267 remain held for artwork;
their existing catalog fields and exports are unchanged.

`printed-review.json` and `card-review.csv` retain the review of all 50 cards.
`package-input.json` records the supplied source hashes, expected pixels, edited
fields and permitted change areas. `pixel-verification.json` independently checks
every decoded export and its protected pixels. Native masters and normalized
authored artwork are retained under `native/`.

Arena's fixed power table now contains the 22 corrected regular Personality
charts. Tests cover printed values, stale deck imports, current PUR, and untouched
charts. Earlier release audits continue to read their retained module and card
snapshots. `integration-files.json` preserves every modified tracked file before
this release; `release.json` pins that index and the supplied review.

`held-sources.json` records provenance for draft artwork only; those drafts are
not part of the release. `handoff.json` identifies the exact uploaded ZIP and
integration baseline. Production uses the normal Security checks and generated
Cloudflare package workflow.

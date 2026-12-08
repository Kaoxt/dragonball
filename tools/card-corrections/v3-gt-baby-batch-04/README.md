# GT Baby Batch 04 reviewed publication

This release publishes 49 reviewed Baby Saga cards from the user's 50-card
handoff, with 122 lossless display, download and existing foil exports. M3
Black Broly Blast remains held for the recorded hair and hand corrections;
its existing catalog record and live images are unchanged. The package's
general publication hold is superseded by the user's request to publish after
validation. Its original README is retained as historical handoff evidence.

The complete original package is retained under `package/`. Its held M3
master, artwork and proofs are review evidence only, outside the public
exports and the eligible release manifest. The 49 installed native SVGs and
normalized linked artwork are retained under `native/`. Every resulting
export has the exact approved decoded pixels; only the reviewed regions
change. Existing frame elements, permanent deck IDs and power charts remain
unchanged. No artwork was generated during publication.

`apply-current.py` uses the unchanged package installer and connects its
historical readers after the completed Batch 03 final-three release. Run it
with the repository path and `--check` to verify this installed release.
Run `python3 tools/card-corrections/v3-gt-baby-batch-04/verify.py` from the
repository to verify all decoded image hashes, exact change counts and bounds,
protected pixels, native master hashes and linked dependencies.

`release.json`, `printed-review.json`, `pixel-verification.json` and
`handoff.json` record the approved input and resulting release. Every modified
tracked file has its exact previous bytes in `integration-files.json` and
`history/`. Earlier audits enter through `pre-gt-baby-batch-04.js` before the
final-three history. Publication uses the normal Security checks and
Cloudflare production-package workflow.

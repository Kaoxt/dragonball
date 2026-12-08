# Publishing 1–50 new cards

The release selector supports unchanged artwork (`site`), a verified card
package (`batch`), and the complete source audit (`full`). The new-card path is
for append-only additions. The existing GT illustration-correction path remains
available separately. Other card edits, shared templates, alternative-portrait
registries and unrecognized files still require the full audit.

## Prepare the reviewed package

Keep approved editable sources, original-card/CRD review evidence and
`review.json` under a new `tools/card-batches/<batch-name>/` directory. Keep the
exact lossless exports at their final `public/assets/cards/` paths. Never invent
review approval or expected image hashes as a substitute for reviewing the
supplied artwork, wording, power stages, native masters and both export sizes.
This command packages an already reviewed release.

The review has `schema: 1` and a `cards` array of 1–50 entries:

| Field | Required value |
| --- | --- |
| `card` | Complete approved catalog record, including original-source attribution, rules, image URLs and checksum revisions. |
| `master` | Path to the retained outlined SVG inside this batch directory. |
| `masterSHA256` | Approved SHA-256 of that exact native master. |
| `evidence` | Original-card/CRD review files, each with `path`, `sha256`, and `bytes`. |
| `exports` | Each approved export with `field`, `path`, `sha256`, `bytes`, `width`, and `height`. |
| `blankPowerReason` | Reviewed explanation when the printed power is intentionally blank. |
| `terminologyReview` | Only for flagged legacy references: exact `rules`, the wording checker's `findings` pairs, and the reviewed `resolution`. |

Required exports are `image` and `downloadImage`. If a card has a separate foil
pair, include `foilImage` and `foilDownloadImage` too. Regular paths are
`public/assets/cards/<id>.webp` and `public/assets/cards/downloads/<id>.webp`.
Foil paths are `public/assets/cards/foil/<id>-foil.webp` and
`public/assets/cards/downloads/foil/<id>-foil.webp`. Display dimensions are
1060×1484 or 1484×1060; downloads are twice those dimensions. Each catalog URL
is the public path plus `?v=` and the first twelve SHA-256 characters.

Fixed Personalities retain `powerStages` in printed order and `powerLevels` in
Arena order. GT Hi-Tech fields retain explicit inheritance positions and printed
zero; GT Backers retain their six positional values. The existing application
tests validate the resulting game/deck behavior.

Start from a committed source checkout with those new files present:

```sh
python3 tools/deployment/card_batches.py prepare tools/card-batches/<batch-name>/review.json
```

Preparation checks the package before writing. It appends the exact reviewed
catalog records and permanent deck IDs, inventories native dependencies, retains
exact previous catalog/ID bytes, and registers the release in
`tools/card-batches/index.json`. It refuses existing identities, reused image
paths, duplicate printed numbers, dirty catalog data and prepared releases.
It does not publish or regenerate images.

Commit the package, exports, catalog, deck IDs and index together. Do not add
batch-specific test registrations, modify old history helpers, or mix unrelated
source changes into that commit. The common verifier checks every package
automatically. When a batch needs new application behavior, register and test
that code in a separate full-audit change first.

## Publication checks

The prior successful audit is validated against its immutable Git tree. The new
tree must add exactly one registered package of at most fifty cards, plus the
expected catalog/ID changes. Existing cards remain identical, deck positions
append, and all other paths/modes stay unchanged. Shared native dependencies
are allowed only when their Git objects are unchanged.

Only new files and explicit native dependencies are fetched. The verifier checks
reviewed data, both image sizes, full lossless decoding, SHA-256/byte counts,
outlined SVGs and their dependency closure, review evidence and exact historical
snapshots. Unchanged images retain their verified hashes without downloading.
Application tests, every card/set route, dependency audit, syntax/bundle checks
and CodeQL still run.

The candidate proof is separate from the successful cache. A failed batch,
application check or package build cannot replace it. Only successful
main-branch checks save a reusable verification record. Publication still uses
the existing current-commit guard and immutable image storage.

Missing/stale proof, invalid packages, deletions, overwrites, shared code changes,
multiple unverified packages or unsupported changes select `full`. This tooling
change itself needs one successful full audit to establish its baseline. Weekly
and manually requested full audits still check the entire collection.

## Full and local checks

```sh
node --test tests/site-release.test.mjs tests/card-batch-release.test.mjs
python3 tools/deployment/card_batches.py verify-all
npm test
npm run check
```

The workflow runs `verify-all` before the full suite. Historical artwork tests
read exact pre-batch catalog/ID snapshots through
`tests/helpers/pre-card-batches.js`; application tests use current data. The
Python reference audit also preserves historical input while examining the
current catalog. Never rewrite old expected hashes to make a new batch pass.

For a sparse local release with a previously successful `audit.json`, commit
the batch and run `node tools/deployment/site-release.mjs plan <audit.json>`.
The result identifies the mode, checked card/image counts, reused images and
candidate `auditPath`. Use that candidate for the existing application-test and
packaging commands. Do not manufacture a trusted starting audit to avoid a full
check.

# Small Cloudflare deployments

The source repository contains many gigabytes of native card sources, historical audit evidence and lossless WebP exports. Cloudflare failed while checking out Git, before any build command ran. Removing `.git` after checkout cannot fix that phase.

## Source and production

`main` remains the complete, authoritative source repository. Do not delete card artwork, native SVGs, audit evidence, or rewrite its history. The source Worker still serves local card files when no `CARD_ASSETS` binding exists, so source development and the current production deployment remain compatible during rollout.

`cloudflare-production` is generated from a verified source commit. It contains the site code, non-card public files, runtime tests and two matching image manifests. It excludes `public/assets/cards/` and production/editing archives. Its initial parent is the repository's original README-only commit, not `main`; subsequent releases append only small production commits. Never merge `main` into this branch.

Security checks runs the dependency audit, application tests, Wrangler checks and CodeQL for every release. Reviewed new-card batches and supported GT artwork corrections can reuse a verified baseline. Other changed audit inputs, missing verification and the weekly scheduled run require the complete source and artwork tests. After a successful push to `main`, Security checks saves a production artifact. The separate Publish Cloudflare package workflow consumes only artifacts from a successful push of this repository's `main`, checks that the source is still current, and updates the production branch without force. The publisher uses GitHub's built-in workflow token and does not require a Cloudflare deployment secret. Old runs cannot overwrite a newer source release.

## Fast site updates, card batches and full artwork audits

For 1–50 new V3 cards, use the reviewed-package workflow in [card-batch-publication.md](card-batch-publication.md). It verifies the complete change against a successful baseline, checks only the new package and its dependencies, and retains previous catalog/ID snapshots for the full historical audit. Unsupported changes still select the full suite.

The earlier source-object cache grew beyond 15 GiB and was repeatedly missing on later builds. A cold release spent about 13 minutes fetching it before any tests ran. Do not cache the entire `.git/objects` directory again.

Security checks saves a small verified image manifest after a successful full or batch main-branch audit. `tools/deployment/site-release.mjs` fingerprints every Git path except a conservative set of reviewed site UI files, community code and Markdown documentation. Card exports, catalog records, core game/deck rules, native sources, audit evidence, test files, dependencies, workflows, deployment tooling and unknown paths remain protected inputs. The image membership and Git blob IDs must also match exactly.

Release-selection and packaging checks run before any large download. When the proof matches, a sparse checkout materializes the site code and non-card assets. `node tools/deployment/site-release.mjs test <audit-path>` runs every registered application test; only the explicitly reviewed files in `tools/deployment/artwork-tests.json` and the artwork reference audit reuse their unchanged results. Newly registered tests run by default. The dependency audit, syntax/bundle checks and independent CodeQL job still run. Packaging validates the proof again, reads and verifies every runtime file against Git, and reuses the original image SHA-256 values without downloading card exports or native editing archives. Image URLs, bytes, private storage and deployment permissions do not change.

The separate `tests/site-pages.test.mjs` checks every current card and set URL against the live page template, including card-specific sharing images and names, and checks shared viewer/mask revisions in both modes. Existing test files, `package.json` and `AGENTS.md` remain intact because historical artwork audits verify their exact revisions. Tests that need the card inventory receive the validated production manifest temporarily; the runner removes it even when a test fails and never overwrites an existing local manifest.

A missing or invalid proof, or a mismatch outside the supported batch paths, falls back to the complete source download and unchanged `npm test` command. The weekly scheduled check always performs that full audit. A manual Security checks run can also request `full_audit`. Only successful full or batch checks on `main` write the cache; pull requests and other branches cannot write a main-branch proof. The first release of this workflow needs one full audit to seed it. An unsupported artwork revision, dependency/test change or cache eviction also needs a full audit before subsequent updates can reuse verification.

Running main-branch checks finish so their successful baseline remains available to later batches; superseded non-main runs may be cancelled. Once a full audit succeeds, subsequent site-only pushes can reuse its small verification record. The publisher checks the exact current source SHA before and immediately before updating production, so an older run cannot overwrite a newer release.

## Full artwork checkout

When a change is ineligible for batch verification, GitHub checks the complete source tree and runs the full artwork suite. It first restores a reusable pack of published WebP files. Git verifies the pack and uses only the objects referenced by the current commit. Up to four independent Git transfers fetch missing objects. A partial transfer falls back to the pinned full snapshot. The checkout must contain every object before tests can run.

The first successful full push to `main` after a source-cache miss seeds one shared pack with up to 6 GiB of unique image bytes. Display images take priority, followed by high-resolution downloads. The cache key stays stable across card revisions so unchanged files remain reusable. Git fetches added and revised files by their new object IDs. When a pack is missing or damaged, Git retrieves the source directly. The separate verified audit manifest controls eligibility for site and batch checks.

## Image storage

The private R2 bucket is `dragonball-card-assets`, bound as `CARD_ASSETS`. Every original `/assets/cards/...webp` and `/assets/cards/downloads/...webp` URL is preserved. Content-addressed keys use the complete SHA-256 of the exact original bytes. No resizing, recompression or native-source changes occur.

The deployment script fetches missing images from the immutable source commit in this public repository, verifies SHA-256 and size, uploads them, then verifies R2's single-part MD5 ETag or reads the object back to check SHA-256. It checkpoints each batch and never deletes stored objects. Subsequent releases transfer only images not already recorded as verified. Preserve this bucket and its `_migration/verified-v1.json` checkpoint; do not manually alter immutable objects. If objects are manually removed, remove the corresponding receipt entries before deployment so they upload again.

The first migration transfers approximately 5.4 GB. It may need more than one build: after 14 minutes it fails safely with a retry instruction, retaining verified progress. Wrangler deployment runs only after the entire image manifest is ready. No production code is replaced after a partial or failed transfer. The REST API client is rate-limited and retries transient failures; credentials are never written into the package or logs.

The Worker accepts only manifest-listed paths, preserves HEAD/conditional/range requests and security headers, and caches by content hash. Missing storage objects fail with a noncached 503. R2 is not made public and has no separate public hostname.

## Cloudflare configuration

The existing `dragonball` Worker under account `c258dd1982f4b993816f209b2b7b57b5` uses this Git build configuration. Preserve it for subsequent releases:

| Setting | Value |
| --- | --- |
| Repository | `Kaoxt/dragonball` |
| Production branch | `cloudflare-production` |
| Other branch builds | Disabled |
| Root directory | `/` |
| Build command | `npm ci --include=optional && npm test && npm run check` |
| Deploy command | `npm run deploy` |
| `SKIP_DEPENDENCY_INSTALL` | `1` |
| `CLOUDFLARE_ACCOUNT_ID` | `c258dd1982f4b993816f209b2b7b57b5` |

The build/deploy environment needs `CLOUDFLARE_API_TOKEN` with R2 storage edit permission as well as the existing Worker deployment permissions. Cloudflare's automatically generated Workers Builds token normally includes R2 edit; verify availability in the actual deploy environment. If it is unavailable, add a securely stored build secret via Cloudflare's dashboard. Do not paste tokens into chat or Git. The script fails before deployment if authentication or permissions are absent. Existing Durable Objects, mail/upload buckets, rate limits, Worker identity and production routes remain unchanged.

After publication, verify the production commit names the intended source SHA, its Cloudflare build succeeded, and the changed files are served by the live site. For artwork releases, verify the added or replaced display/download exports against their approved SHA-256 records and card-page routes. Use that release's catalog and manifest counts; historical card totals are not a current deployment check.

## Local package verification

After committing the source changes:

```sh
python3 tools/deployment/card_batches.py verify-all
npm test
npm run check
node tools/deployment/package-release.mjs /absolute/new-output-directory
```

In the output directory run `npm ci`, `npm test`, and `npm run check`. Packaging rejects dirty/mismatched runtime files, unpinned source SHAs, incomplete manifests and output larger than 100 MiB. Do not run the storage sync until the intended Cloudflare account is authenticated. Production rollback uses an earlier production branch commit and its retained immutable image keys; do not delete historical R2 objects.

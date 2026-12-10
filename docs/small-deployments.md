# Small Cloudflare deployments

The source repository contains many gigabytes of native card sources, historical audit evidence and lossless WebP exports. Cloudflare failed while checking out Git, before any build command ran. Removing `.git` after checkout cannot fix that phase.

## Source and production

`main` remains the complete, authoritative source repository. Do not delete card artwork, native SVGs, audit evidence, or rewrite its history. The source Worker still serves local card files when no `CARD_ASSETS` binding exists, so source development and the current production deployment remain compatible during rollout.

`cloudflare-production` is generated from a verified source commit. It contains the site code, non-card public files, runtime tests and two matching image manifests. It excludes `public/assets/cards/` and production/editing archives. Its initial parent is the repository's original README-only commit, not `main`; subsequent releases append only small production commits. Never merge `main` into this branch.

Security checks runs the dependency audit, application tests, Wrangler checks and CodeQL for every release. Artwork changes, changed audit inputs, missing verification and the weekly scheduled run also require the complete source and artwork tests. After a successful push to `main`, Security checks saves a production artifact. The separate Publish Cloudflare package workflow consumes only artifacts from a successful push of this repository's `main`, checks that the source is still current, and updates the production branch without force. The publisher uses GitHub's built-in workflow token and does not require a Cloudflare deployment secret. Old runs cannot overwrite a newer source release.

## Fast site updates and full artwork audits

The earlier source-object cache grew beyond 15 GiB and was repeatedly missing on later builds. A cold release spent about 13 minutes fetching it before any tests ran. Do not cache the entire `.git/objects` directory again.

Security checks saves a small verified image manifest after a successful main-branch artwork audit. The planner fingerprints every Git path except reviewed site UI files, community code and Markdown documentation. Regular News WebP and SVG files and the six inputs used to reproduce the Hi-Tech News illustrations qualify as site files. Card exports, catalogs, game and deck rules, native card sources, audit evidence, tests, dependencies, workflows, deployment tools and unknown paths remain protected. The card image inventory and Git blob IDs must match exactly.

Release-selection and packaging checks run before any large download. With a matching proof, a sparse checkout materializes the site code and non-card assets. `node tools/deployment/site-release.mjs test <audit-path> site` runs every registered application test. The artwork suites in `tools/deployment/artwork-tests.json` and the artwork reference audit reuse their verified results. New tests run by default. Packaging validates the proof again and verifies the bytes of every runtime file against Git.

An eligible GT artwork batch can include site edits. The batch verifier checks each changed front, both export sizes, its editable master, catalog revisions and history. Suites in `tools/deployment/batch-test-sources.json` reuse their results for an exact match and run again in batch mode with their listed sources. For example, the Z Hi-Tech suite checks the whole catalog and both exports for its 57 cards whenever a batch changes artwork. A missing source or failing test blocks the package.

The separate `tests/site-pages.test.mjs` checks every current card and set URL against the live page template, including card-specific sharing images and names, and checks shared viewer/mask revisions in both modes. Existing test files, `package.json` and `AGENTS.md` remain intact because historical artwork audits verify their exact revisions. Tests that need the card inventory receive the validated production manifest temporarily; the runner removes it even when a test fails and never overwrites an existing local manifest.

A missing, invalid or mismatched proof falls back to the complete source download and unchanged `npm test` command. The weekly scheduled check always performs that full audit. A manual Security checks run can also request `full_audit`. Only successful full checks on `main` write the cache; pull requests and other branches cannot write a main-branch proof. The first release of this workflow needs one full audit to seed it. A new artwork revision, dependency/test change or cache eviction also needs a full audit before subsequent site-only updates can use the faster path.

On `main`, the queue looks up the exact artwork fingerprint and the current branch head before assigning an audit runner. A push already superseded at that point yields to the current commit. A push with an existing proof can proceed alongside an unrelated full audit. Each group keeps its running check and the latest waiting push. Jobs restore and validate the actual manifest after waiting. A cache lookup error sends the push through the artwork group. CodeQL starts independently for each main push. Publication requires successful checks on the same source commit. The publisher filters superseded runs before downloading their packages and verifies the source again before promotion.

## Full artwork checkout

For a card correction, GitHub still checks the complete source tree and runs the full artwork suite. It first restores a reusable pack of published WebP files. Git verifies the pack and uses only the objects referenced by the current commit. Up to four independent Git transfers fetch missing objects. A partial transfer falls back to the pinned full snapshot. The checkout must contain every object before tests can run.

The first successful full push to `main` after a source-cache miss seeds one shared pack with up to 6 GiB of unique image bytes. Display images take priority, followed by high-resolution downloads. The cache key stays stable across card revisions so unchanged files remain reusable. Git fetches added and revised files by their new object IDs. When a pack is missing or damaged, Git retrieves the source directly. The separate verified audit manifest controls eligibility for site-only checks.

## Publishing an isolated News update

A main push that changes only News images, the News shell, its styles or its renderer can publish while a card audit runs. GitHub starts from the compact package already verified on the public domain. The changed files must match their expected previous versions, and the News modules and community API must be compatible with that package. GitHub runs the News and production tests, dependency audit, Wrangler dry run and the source's CodeQL check before publishing the tested files. A changed baseline, removal, or mixed push uses the regular release process.

The public release-version.json identifies both the site update and the source of its cards. When the existing artwork proof is available, the regular site release handles the push by itself. If the full audit catches up with an isolated release and confirms identical runtime files and card images, GitHub rechecks the existing package. New card bytes or other runtime differences publish in the complete package. The live check compares the expected homepage, changed static files, both changed card export sizes and their rendered card pages with responses from dragonballocg.com. Its GitHub status is **Verified on dragonballocg.com**. A check that sees old or incorrect bytes stays pending until it succeeds or times out.

Report an update as **finished** only after verifying the requested result on its public page. For an interactive change, exercise the changed behavior there. Report an earlier stage as committed, deploying or awaiting live verification. Include the page and what was checked.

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
npm test
npm run check
node tools/deployment/package-release.mjs /absolute/new-output-directory
```

In the output directory run `npm ci`, `npm test`, and `npm run check`. Packaging rejects dirty/mismatched runtime files, unpinned source SHAs, incomplete manifests and output larger than 100 MiB. Do not run the storage sync until the intended Cloudflare account is authenticated. Production rollback uses an earlier production branch commit and its retained immutable image keys; do not delete historical R2 objects.

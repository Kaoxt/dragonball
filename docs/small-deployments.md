# Small Cloudflare deployments

The source repository contains many gigabytes of native card sources, historical audit evidence and lossless WebP exports. Cloudflare failed while checking out Git, before any build command ran. Removing `.git` after checkout cannot fix that phase.

## Source and production

`main` holds the code, card data, templates, historical artwork and release records. Keep the existing files and history intact. New Restored Score images go directly to private R2. The source Worker still serves local files when no `CARD_ASSETS` binding exists.

`cloudflare-production` is generated from a verified source commit. It contains the site code, non-card public files, runtime tests and two matching image manifests. It excludes `public/assets/cards/` and production/editing archives. Its initial parent is the repository's original README-only commit, not `main`; subsequent releases append only small production commits. Never merge `main` into this branch.

Security checks runs the dependency audit, application tests, Wrangler checks and CodeQL for every release. Artwork changes, changed audit inputs, missing verification and the weekly scheduled run also require the complete source and artwork tests. After a successful push to `main`, Security checks saves a production artifact. The separate Publish Cloudflare package workflow consumes only artifacts from a successful push of this repository's `main`, checks that the source is still current, and updates the production branch without force. The publisher uses GitHub's built-in workflow token and does not require a Cloudflare deployment secret. Old runs cannot overwrite a newer source release.

## Fast site updates and full artwork audits

The production upload manifest records each original file’s size, SHA-256 and storage key. The Worker manifest stores each size and digest once. The Worker derives the key as `sha256/<digest>.webp`. Release verification reconstructs every key and compares the full records before upload, including regular and foil downloads.

The earlier source-object cache grew beyond 15 GiB and was repeatedly missing on later builds. A cold release spent about 13 minutes fetching it before any tests ran. Do not cache the entire `.git/objects` directory again.

Security checks saves a small verified image manifest after a successful main-branch artwork audit. The planner fingerprints every Git path except reviewed site UI files, community code, Markdown documentation and the explicitly listed UI regression tests. This lets a card-search change ship with its regression test and an Arena layout change ship with its font, portraits and browser specs. The application suites run for every release. The Arena browser workflow runs on changes to the listed specs. Card exports, catalogs, core game and deck rules, native sources, audit evidence, artwork tests, test helpers, dependencies, workflows and unknown paths stay in the fingerprint. The card image inventory and Git blob IDs must match exactly.

Release-selection and packaging checks run before any large download. With a matching proof, a sparse checkout materializes the site code and non-card assets. `node tools/deployment/site-release.mjs test <audit-path> site` runs every registered application test. The artwork suites in `tools/deployment/artwork-tests.json` and the artwork reference audit reuse their verified results. New tests run by default. Packaging validates the proof again and verifies the bytes of every runtime file against Git.

An eligible GT artwork batch can include site edits. The batch verifier checks each changed front, both export sizes, its editable master, catalog revisions and history. Suites in `tools/deployment/batch-test-sources.json` reuse their results for an exact match and run again in batch mode with their listed sources. For example, the Z Hi-Tech suite checks the whole catalog and both exports for its 57 cards whenever a batch changes artwork. A missing source or failing test blocks the package.

The separate `tests/site-pages.test.mjs` checks every current card and set URL against the live page template, including card-specific sharing images and names, and checks shared viewer/mask revisions in both modes. Existing test files, `package.json` and `AGENTS.md` remain intact because historical artwork audits verify their exact revisions. Tests that need the card inventory receive the validated production manifest temporarily; the runner removes it even when a test fails and never overwrites an existing local manifest.

If the exact cache entry is missing on a main push, the runner checks the latest compact production commit for a successful **Verified on dragonballocg.com** status from GitHub Actions. It reads that package’s image manifest and identifies the source that supplied the cards. It can restore the proof only when all protected inputs and every card image Git object still match. A mismatch preserves the earlier cache candidate for batch verification. With no usable proof, the complete checkout and `npm test` run. The weekly schedule and the manual `full_audit` option always run the full audit.

On `main`, a push with a cached proof can start its site checks immediately. Pushes missing the same proof share a queue so one full audit can supply it for all of them. A different artwork fingerprint gets its own queue. Each runner validates the actual proof before using it. CodeQL starts independently for each main push. Publication requires successful checks on the same source commit. The publisher filters superseded runs and checks the source again before promotion.

## Full artwork checkout

For a card correction, GitHub still checks the complete source tree and runs the full artwork suite. It first restores a reusable pack of published WebP files. Git verifies the pack and uses only the objects referenced by the current commit. Up to four independent Git transfers fetch missing objects. A partial transfer falls back to the pinned full snapshot. The checkout must contain every object before tests can run.

The first successful full push to `main` after a source-cache miss seeds one shared pack with up to 6 GiB of unique image bytes. Display images take priority, followed by high-resolution downloads. The cache key stays stable across card revisions so unchanged files remain reusable. Git fetches added and revised files by their new object IDs. When a pack is missing or damaged, Git retrieves the source directly. The separate verified audit manifest controls eligibility for site-only checks.

## Publishing News and stylesheet updates during an artwork audit

A main push that changes only News images, the News shell, its styles or its renderer can publish while a card audit runs. GitHub starts from the compact package already verified on the public domain. The changed files must match their expected previous versions, and the News modules and community API must be compatible with that package. GitHub runs the News and production tests, dependency audit, Wrangler dry run and the source's CodeQL check before publishing the tested files. A changed baseline, removal, or mixed push uses the regular release process.

The same workflow can publish edits to existing site stylesheets during a card release. A page in the same push may update the cache key of a changed stylesheet. Its remaining HTML must match the live page exactly. GitHub parses the old and new CSS using the production package’s pinned build tools and compares every stylesheet import and asset URL. Changed dependencies, computed image URLs, new files and functional page changes use the regular workflow. Consecutive compatible edits can ship together. If the preceding package is still deploying, the workflow briefly waits for its live verification. The public release marker records the site and card sources separately until the complete release catches up.

A change confined to this release workflow, its tests or its documentation can also pick up a recently queued stylesheet edit. Its files must still match the complete original edit on main and pass the same live-package checks.

The public release-version.json identifies both the site update and the source of its cards. When the existing artwork proof is available, the regular site release handles the push by itself. If the full audit catches up with an isolated release and confirms identical runtime files and card images, GitHub rechecks the existing package. New card bytes or other runtime differences publish in the complete package. The live check compares the expected homepage, changed static files, both changed card export sizes and their rendered card pages with responses from dragonballocg.com. Its GitHub status is **Verified on dragonballocg.com**. A check that sees old or incorrect bytes stays pending until it succeeds or times out.

Report an update as **finished** only after verifying the requested result on its public page. For an interactive change, exercise the changed behavior there. Report an earlier stage as committed, deploying or awaiting live verification. Include the page and what was checked.

## Publish a Restored Score batch

1. Save the originals, editable masters, approved renders and verification evidence in the private Dragon Ball OCG Drive archive. Keep the working folder outside Git. Use the same proof format as `tools/card-corrections/restored-score-saiyan-101-200/manifest.json`. Each record in `cards` needs a catalog `id`, plus `display` and `download` records with `sha256`, `bytes`, `width`, `height` and `lossless`. Verify the decoded pixels against the approved renders during artwork review.
2. Place each lossless preview at `exports/<id>.webp` (1060 × 1484) and its lossless print file at `exports/downloads/<id>.webp` (2500 × 3500). Run the dry run from the repository root.

   ```sh
   node tools/deployment/upload-restored.mjs --dry-run ../batch/manifest.json ../batch/exports
   ```

3. Supply `CLOUDFLARE_API_TOKEN` through the publishing environment's secret manager. Use a token with read and write access for the card bucket only. The Cloudflare build has separate credentials. Keep tokens out of commands, chat, Drive archives, source files and logs.

   ```sh
   node tools/deployment/upload-restored.mjs --upload ../batch/manifest.json ../batch/exports
   ```

4. Review the diff of `tools/deployment/restored-score.json` and any account help text about set coverage. Commit the registry with the normal reviewed site changes. New WebPs under the local restored folder are ignored. Existing tracked exports for Saiyan Saga #1–200 stay in Git and must match the registry exactly. The uploader refuses to overwrite a registered card with different bytes.
5. Check the public release marker and both URLs for each changed card after deployment. Verify the gallery, enlarged view and download with the saved Restored Score preference. The packaged viewer includes the additional IDs, so use the built package when testing new restorations. The source viewer alone includes the original 200.

### Correct existing Restored Score artwork

For a correction to an R2-only card, retain the two previous exports and the exact records for the reviewed cards from `tools/deployment/restored-score.json` in a separate `expected-pair.json` with the same schema. Check the printed reference, both finished images and any small portraits as described in [the artwork review](original-anatomy-and-perspective.md). Keep the replacement proof separate from new cards.

```sh
node tools/deployment/upload-restored.mjs --dry-run --replace-from ../batch/expected-pair.json ../batch/manifest.json ../batch/exports
```

For an approved release, use the same arguments with `--upload` in the publishing environment. The default command still rejects changed pairs. Explicit replacement requires the same IDs in both files and exact previous sizes and hashes in the registry. If a record changed, review the newer artwork first. This option excludes the Git-backed Saiyan Saga 1–200 and live adoption. Continue with the normal registry review and both live checks above.

The upload command checks the whole batch before writing, skips existing objects and reads each object back. It saves the registry atomically after both files for every card pass. Retry the same command after an interruption. Uploading alone leaves the site unchanged. For previously published cards, `--adopt-live ../batch/manifest.json` checks the two public files against the approved hashes without writing to R2.

Registry changes can reuse the previous Git artwork audit. Packaging reads the registry from the exact source commit and validates all pairs against the catalog and any overlapping Git exports. The Cloudflare build reads new and changed objects directly from R2 and checks the SHA-256, length, WebP format and dimensions before activating the release. It records the verified digest and size by URL in the R2 checkpoint. A missing or damaged new object stops deployment. Subsequent builds can skip unchanged immutable objects. Roll back with the previous reviewed registry and retained R2 keys.

## Image storage

The private R2 bucket is `dragonball-card-assets`, bound as `CARD_ASSETS`. Every original `/assets/cards/...webp` and `/assets/cards/downloads/...webp` URL is preserved. Content-addressed keys use the complete SHA-256 of the exact original bytes. No resizing, recompression or native-source changes occur.

For legacy images outside the registry, the deployment script fetches missing files from the pinned Git commit. It verifies SHA-256 and size before upload and checks R2's single-part MD5 ETag or reads the object back to check SHA-256. It checkpoints each batch and retains the stored objects. Preserve the bucket and its `_migration/verified-v1.json` checkpoint. If an object is lost, restore the exact approved bytes and verify them before the next release.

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

In the output directory run `npm ci`, `npm test`, and `npm run check`. Packaging rejects dirty/mismatched runtime files, unpinned source SHAs and incomplete manifests. Both packaging and publication enforce the 400 MiB limit in `tools/deployment/package-size.mjs` on the total uncompressed package size. Card images stored in R2 are excluded. Do not run the storage sync until the intended Cloudflare account is authenticated. Production rollback uses an earlier production branch commit and its retained immutable image keys; do not delete historical R2 objects.

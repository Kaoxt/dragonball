# Baby Saga final three reviewed cards

This release completes the three artwork holds from GT Baby Batch 03: #249,
#266 and #267. The user's finished ZIP is retained intact under `package/`,
including eight canonical lossless exports, three editable native masters,
linked artwork, print references, masks and the recorded #267 costume repair.
The supplied WebPs are installed byte for byte; no artwork was regenerated.

Only the three catalog patches are applied. Arena's fixed charts for #266 and
#267 follow their corrected printed values. All earlier 47-card exports,
unrelated catalog properties and permanent deck IDs are unchanged.

Run `python3 tools/card-corrections/v3-gt-baby-final-three/verify.py` to repeat
the independent pixel checks. `pixel-verification.json` records the eight decoded exports,
exact change counts and bounds, and protected pixels against the prior live
files. `integration.json` identifies the source ZIP and pins the reversible
history in `integration-files.json`. Every modified tracked file has its
exact earlier bytes retained under `history/`.

Historical audits enter through `pre-gt-baby-final-three.js` before the existing
Batch 03 chain. The earlier Batch 03 audit still describes its original held
state; this release supplies the completion without rewriting that evidence.
The current deck/Arena tests cover the corrected charts and stale deck imports.
Publication uses the normal Security checks and Cloudflare package workflow.

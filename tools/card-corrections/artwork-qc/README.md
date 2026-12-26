# Localized artwork repairs

Before repairing a hidden limb or lost detail, [locate the original scene and check the finished card in its own theme](../../../docs/original-anatomy-and-perspective.md#find-the-scene-before-repairing-hidden-artwork). Record the reference and any unresolved details in the batch review.

Each batch has an immutable source commit, catalog changes, a review log and independent verification for both export sizes. Run `python3 tools/card-corrections/artwork-qc/verify.py` from a complete source checkout to replay every masked patch and check all decoded RGBA pixels. The solid Starburst suite runs this check during the artwork audit.

The alpha channel of each PNG is its edit mask. The origin is measured from the top left corner of the corresponding full export. For each version, the raw bytes at the recorded before path are the original Git blob. The catalog snapshot is gzip compressed. The next revision’s before file supplies a historical result when the same path changes again. The combined integration index keeps earlier historical tests pinned to the exact state before this series.

These checks address the scoped artwork corrections and preserve the pre-existing review evidence. Refer to each batch for visual observations and correction details.

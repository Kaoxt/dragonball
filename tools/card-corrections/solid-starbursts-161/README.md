# Solid Starbursts and December 21 card audit

The approved OCG-Corrections-Codex.zip has SHA-256 d65f9485c260893ff95a3cf3edd493563f3a44894c74f58d18f99ceee6a0fb93. The archive contains the editable layers, masks and exact pixel patches referenced by verification.json. The full exports, comparison proof and source archive are retained together in the project's private Drive archive.

75 hollow symbols were filled and 71 missing symbols were restored. Eight type changes include three cards with a restored symbol. CR7 has two corrected Saibaimen references. R14, R18, CP5, CP11, CP15, CP23 and CP25–27 received masked artwork repairs. Outer contours and scenery hidden in the original prints were reconstructed. No optional wording or format changes are included.

For historical checks start with tests/helpers/pre-solid-starbursts.js. The before directory reuses the original Git blobs. The 326 approved replacement WebPs were decoded and checked against the archived source plus the masked changes at each output resolution. Verification hashes cover the encoded WebPs and decoded RGBA pixels. The catalog retains its original IDs and ordering.

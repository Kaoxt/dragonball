Dragon Ball OCG • GT Baby Saga • Batch 04

This ZIP prepares 49 existing cards on a local Kaoxt/dragonball checkout. Publication is on hold. The separate companion PDF shows the print, existing site front and revised proof for all 50 cards.

The queue contains 34 Broly: The Second Coming movie promos, OP2–OP16 and Black Machine Gun P1. It follows Batch 03. The audit found 34 printed gameplay differences. 33 of those rule corrections are in the installer. All 31 attack panels and all 72 stage values across six Personalities were checked. Existing card IDs and deck order are preserved.

Black Broly Blast M3 is a held proof. The raised green sphere and dark attack scene are in place. The hair should be pale gold and the lowered hand should be open. Its editable artwork, master, corrected rules and both lossless proofs are included for the next art pass. The installer skips its site entry.

Using this batch

Unzip to a folder outside your local checkout. If staging Batch 03 in the same checkout, apply Batch 03 first to keep the retained artwork history in order. Batch 04 can also be staged directly on the current Batch 02 site baseline. Use the repository's V3 fonts and template assets, Inkscape, and Python with Pillow, NumPy and SciPy. Authoring used Inkscape 1.4 (e7c3feb100, 2024-10-09).

  python3 apply.py /path/to/dragonball --check
  python3 apply.py /path/to/dragonball --apply --jobs 3
  cd /path/to/dragonball
  node --test tests/gt-baby-batch-04.test.js

The installer verifies earlier files and works locally. It reconstructs 122 lossless fronts, including the existing foil option on 12 cards. The display images measure 1060 × 1484 and the downloads measure 2120 × 2968. It updates URLs with the resulting checksums. A second --check validates the installed revision. A local checkout that holds previously rendered, checksum-matched exports can supply them through --reuse-exports.

Contents

• art/ and masters/ contain all 50 editable sources. The installer expands each lossless illustration into the native project PNG. A Simple Wish M1 also has seven editable SVG groups for its star markings.
• review.json and card-review.csv record the print and site links, each visual finding, game text, costs, damage boxes, Endurance and Personality values.
• release-input.json lists the eligible cards and approved pixel digests. held-sources.json and held/ retain the excluded proof.
• apply.py, render_fronts.py, history.js and verify.test.mjs provide local integration and verification. checksums.sha256 covers the package contents.

Sinister Onslaught M34 is an Energy attack costing 5 stages and dealing 10 life cards. Its hit discards the opponent's Drills until they have one left. Black Machine Gun P1 deals 4 stages of Physical damage and has Remain 2. Saiyan Doubled Kamehameha M30 retains the Expanded CRD wording for the level of the current MP.

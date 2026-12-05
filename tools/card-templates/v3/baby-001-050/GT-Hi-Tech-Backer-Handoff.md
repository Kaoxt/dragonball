# Baby Saga GT backer handoff

The approved approach uses the current v3 Hi-Tech personality layout with one selected backer for the entire Main Personality stack. This first batch supplies the backer records below. It does not supply actual GT Hi-Tech personalities or their transparency masks.

| No. | Backer | Named eligibility | PUR | Top-six stages, in original order |
|---|---|---|---:|---|
| 10 | Baby Vegeta's Immobile Defense | Baby Vegeta | 3 | 11,600,000; 10,600,000; 9,600,000; 8,600,000; 7,600,000; 6,600,000 |
| 11 | Baby Vegeta's Viciousness | Baby Vegeta | 6 | 8,920,000; 8,610,000; 8,300,000; 7,990,000; 7,680,000; 7,370,000 |
| 12 | Baby's Evil Plans | Baby | 5 | 1,300,000; 1,200,000; 1,150,000; 1,100,000; 1,050,000; 1,000,000 |
| 42 | Fiesta Pan | Pan | 7 | 1,330,000; 1,270,000; 1,210,000; 1,150,000; 1,090,000; 1,030,000 |
| 44 | General Rilldo's Rocket Punch | General Rilldo | 3 | 5,000,000; 4,900,000; 4,800,000; 4,700,000; 4,600,000; 4,500,000 |
| 46 | Goku's Chin Break | Goku | 4 | 11,600,000; 11,500,000; 11,400,000; 11,300,000; 11,200,000; 11,100,000 |
| 47 | Goku's Energy Spray | Goku | 6 | 7,100,000; 6,800,000; 6,500,000; 6,200,000; 5,900,000; 5,600,000 |

All seven are Freestyle and have no additional styled-backer restriction. Their named eligibility still applies.

Record each future Hi-Tech's printed stages, PUR, power and attack attributes, plus an explicit per-field inheritance mask, directly from its scan. Missing OCR is not an inheritance mask. Reject a combination if a necessary mask or source value is unverified. A printed zero is a real fixed value.

Backer `power` and `attack` data are stored in `gt-backers.json`. The original card's Endurance is recorded separately; it is not automatically treated as an additional inheritable field. Apply the actual Hi-Tech's verified mask and the rules in the retained Expanded CRD.

Persist one `backerCardId` with the MP stack. It does not count toward Life Deck size or copy limits and must not change during a match. Carry the same choice through save/load, export/import, sharing, and game snapshots. Generate the same resolved image and numerical values for both players.

Use cache keys incorporating the base Hi-Tech revision, backer revision, renderer revision, and finish. A change to any one invalidates the cached composite. Preserve all fixed fields and all artwork pixels; render replacement text using the same native fonts and icons as the base.

Before enabling play, test named/style compatibility, partial top-six inheritance, fixed zeros, fixed versus inherited power text and attack fields, long values, wrapping, round trips, and Arena snapshots. Compare composite pixels outside the designated inherited regions to the base card.

Source: original Baby Saga scans in `originals/`, the current supplied `Expanded-CRD.txt`, and the previously approved GT Hi-Tech/backer production plan. No synthetic demonstration stats are used in these seven records.

# Arena card effects — December 6, 2026

Physical and energy attacks now run their supported immediate text before the defender responds and HIT text only after an unstopped attack. Setups, Drills, MP/Ally powers, and Dragon Balls share a resumable authoritative effect queue with private target/cost choices, Undo, and movement/counter animations.

Static effect-text coverage, not a claim of complete rules conformance. Numeric damage and its conditions are evaluated separately at runtime. Unrecognized activated clauses pause for table resolution; unrecognized continuous clauses are identified in the inspector. GT Hi-Tech fronts inherit their selected backer at runtime.

| Type | Published cards | Explicit handlers | No unrecognized effect text | Printed exceptions remain |
| --- | ---: | ---: | ---: | ---: |
| Physical Combat | 739 | 0 | 264 | 475 |
| Dragon Ball | 45 | 45 | 45 | 0 |
| Setup | 297 | 0 | 56 | 241 |
| Energy Combat | 476 | 0 | 172 | 304 |
| Main Personality | 588 | 0 | 147 | 441 |
| Event | 255 | 0 | 26 | 229 |
| Drill | 248 | 0 | 41 | 207 |
| Battleground | 14 | 0 | 1 | 13 |
| Location | 18 | 0 | 2 | 16 |

All 45 Dragon Balls have explicit handlers reviewed against the published native wording and the supplied Expanded CRD. Capture asks whether to use all or none of the powers; continuous/floating powers transfer or cancel accordingly. Seven played Balls win immediately; seven captured Balls must be retained until the next turn.

Supported shared operations include anger, stages, fixed/X life costs, draw/recovery, private card search and selection, discard/banishment, common damage/PUR modifiers, successful-attack/block/entry/turn triggers, Empower, Remain, and supported conditional/optional effects. Ally control uses its own stages and power usage limit. Early Saiyan rules and alignments are restored from reviewed native source records without editing card images.

Complex attachments, copied non-Dragon-Ball powers, arbitrary text replacement, sequential multiple attacks, some conditional modifiers/restrictions, and exceptional searches still require table resolution. Static recognition is conservative and does not count these as complete automation. Run `npm run audit:arena-cards` for the per-card exception list; rerun with `-- --write` to refresh this summary.

Validation covers both players, hidden choices/reconnect, duplicate actions, costs, block/HIT timing, card destinations, all 45 Dragon Ball immediate programs, continuous effects, and gameplay regression tests. Browser tests run on desktop and mobile-sized clients.

# Dragon Ball GT set covers

The four approved GT covers are published ahead of their card sets. Each uses the silver Dragon Ball GT masthead, “Online Card Game,” and its packaging-inspired set wordmark. Super 17 uses the final corrected silver-masthead artwork.

The Cards directory automatically shows each cover when the published catalog contains every number in its main checklist with `status: "Ready"`, `image`, and `downloadImage`. Publishing the final required card activates the cover in both server-rendered HTML and the browser. There is no manual completion toggle or scheduled job.

| Set | Required main checklist | Cover filename |
| --- | --- | --- |
| Baby Saga | 1–301 | `baby-saga-cover.webp` |
| Super 17 Saga | 1–154 | `super-17-saga-cover.webp` |
| Shadow Dragon Saga | 1–292 | `shadow-dragon-saga-cover.webp` |
| Lost Episodes | 1–154 | `lost-episodes-saga-cover.webp` |

Numbered starter and Hi-Tech cards belong to these checklists. Promos, preview cards, scouters outside the main checklist, and alternate printings do not delay release or substitute for a missing number. Leading-zero numbers are equivalent. Each set is evaluated independently; a partial set remains available through its own URL, the set filter, and Browse all cards while its directory cover stays hidden. The GT section itself stays hidden until at least one GT set is complete. GT previews released in Kid Buu Saga remain with that original Z release.

`Lost Episodes Saga` and `Super Android 17 Saga` are supported aliases, as are GT and Dragon Ball GT name prefixes. Keep one consistent catalog set name per release so cards are not split across categories.

Checklist references: [Baby Saga](https://www.tcdb.com/ViewSet.cfm/sid/256256/2004-Score-Dragon-Ball-GT-Baby-Saga), [Super 17 Saga](https://www.tcdb.com/ViewSet.cfm/sid/256260/2004-Score-Dragon-Ball-GT-Super-17-Saga), [Shadow Dragon Saga](https://www.tcdb.com/ViewSet.cfm/sid/256259/2004-ScoreDragonBallGT-ShadowDragonSaga), and [Lost Episodes](https://www.tcdb.com/ViewSet.cfm/sid/256257/2004-Score-Dragon-Ball-GT-Lost-Episodes). The Baby and Shadow Dragon numbered endpoints are also listed by [ccgdb Baby](https://www.ccgdb.com/dragon-ball-z-tcg/baby-saga) and [ccgdb Shadow Dragon](https://www.ccgdb.com/dragon-ball-z-tcg/shadow-dragon-saga).

Exports live in `public/assets/sets/`, at 424×594 and 848×1187, resized proportionally without cropping or redrawing the approved 1060×1484 images. `tools/site-revisions/gt-set-covers-20261205/covers.json` records source identities and export hashes. Existing artwork audit manifests retain their original hashes through the new reversible integration snapshots.

The release rules are in `public/cards/card-links.js`; `public/cards/set-directory.js` applies visibility. `tests/card-pages.test.js` covers all four final-card transitions, incomplete exports, duplicate numbers, promos, aliases, and independent visibility.

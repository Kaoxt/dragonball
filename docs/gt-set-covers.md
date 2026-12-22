# Dragon Ball GT set covers

The four approved GT covers are published ahead of their card sets. The directory places the Dragon Ball GT logo above the grid. Each cover displays its original colors, characters and packaging-inspired set wordmark.

The gallery shows Baby Saga, Super 17 Saga, Shadow Dragon Saga and Lost Episodes Saga in that order. Each cover appears as soon as one numbered card has `status: "Ready"`, `image` and `downloadImage`. The tile reports the published card count. The Worker and browser share this rule. The set dropdown lists the Z sagas, Promotional Cards, then the GT releases.

The GT set pages display their booster wordmarks beside the Cards heading. Baby Saga uses the full cover to preserve the tip of the Y. Super 17, Shadow Dragon and Lost Episodes use the framed covers. GT Promotional Cards stacks the original GT mark over its title bar. Baby Saga and Super 17 Saga retain their horizontal sharing banners on a transparent 2172 × 724 canvas. Both leave 64 clear pixels between the visible emblem and the lettering. Super 17 pairs the gold RR shield from its card masters with the silver-and-gold set name.

| Set | Main checklist | Cover filename |
| --- | --- | --- |
| Baby Saga | 1–301 | `baby-saga-cover.webp` |
| Super 17 Saga | 1–154 | `super-17-saga-cover.webp` |
| Shadow Dragon Saga | 1–292 | `shadow-dragon-saga-cover.webp` |
| Lost Episodes Saga | 1–154 | `lost-episodes-saga-cover.webp` |

Numbered starter and Hi-Tech cards belong to these checklists. Promos, preview cards, scouters outside the main checklist, and alternate printings do not delay release or substitute for a missing number. Leading-zero numbers are equivalent. Each set is evaluated independently. Partial sets remain available through their own URLs, the set filter, and Browse all cards. The GT section appears whenever at least one cover is visible. GT previews released in Kid Buu Saga remain with that original Z release.

`Lost Episodes` and `Super Android 17 Saga` are supported aliases, as are GT and Dragon Ball GT name prefixes. Keep one consistent catalog set name per release so cards are not split across categories.

Checklist references: [Baby Saga](https://www.tcdb.com/ViewSet.cfm/sid/256256/2004-Score-Dragon-Ball-GT-Baby-Saga), [Super 17 Saga](https://www.tcdb.com/ViewSet.cfm/sid/256260/2004-Score-Dragon-Ball-GT-Super-17-Saga), [Shadow Dragon Saga](https://www.tcdb.com/ViewSet.cfm/sid/256259/2004-ScoreDragonBallGT-ShadowDragonSaga), and [Lost Episodes](https://www.tcdb.com/ViewSet.cfm/sid/256257/2004-Score-Dragon-Ball-GT-Lost-Episodes). The Baby and Shadow Dragon numbered endpoints are also listed by [ccgdb Baby](https://www.ccgdb.com/dragon-ball-z-tcg/baby-saga) and [ccgdb Shadow Dragon](https://www.ccgdb.com/dragon-ball-z-tcg/shadow-dragon-saga).

Exports live in `public/assets/sets/`, at 424×594 and 848×1187, as full-bleed 5:7 sources. The directory uses 424×445 and 848×890 artwork in `public/assets/sets/framed/` with room for the visible arms and hands. `tools/site-revisions/gt-set-covers-20261205/covers.json` records the original December 5 release. Existing artwork audit manifests retain their original hashes through the new reversible integration snapshots.

The release rules are in `public/cards/card-links.js`. The shared renderer in `public/cards/set-directory.js` applies them. `tests/card-pages.test.js` covers first-card and final-card visibility, directory and dropdown order, incomplete exports, duplicate numbers, promos, and aliases.

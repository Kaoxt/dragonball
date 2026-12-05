# Booster lettering for the first seven set covers

The user replaced the uniform title-size rule with the actual typography and
wordmark proportions of each original Score booster. Cell Games also replaces
the hero trio with the user's Perfect Cell reaching pose from 1000034231.webp.
The current visual direction is in `docs/set-cover-art-direction.md`.

The seven existing site covers receive new 424- and 848-pixel-wide WebP exports.
They retain their native image proportions and fit within the existing 5:7 grid
tiles without stretching the lettering. The Cards module and image URLs have
a fresh cache revision. Set names, card records, routes and search are unchanged.

`covers.json` records the generated source hashes, prior exports and new exports.
`prompts.json` and `references.json` retain the generation instructions and source
identities. The new Babidi, Buu, Fusion, Kid Buu and Promotional collection covers
remain separate review artwork in this release.

Earlier release manifests are immutable. The small reversible UI and guidelines snapshots enter
the history through `tests/helpers/pre-set-cover-lettering.js` before the previous
seven-cover and card-artwork revision chains.

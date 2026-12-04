# West Kai Sensei artwork centering

World Games Saga #156 previously placed West Kai's face left of the portrait
window. The user's December 3 screenshot requests a centered image.

The original illustration moves right by 201 native units with its width,
height and vertical position unchanged. The midpoint between the eye and
monocle is now approximately x529.9 on the 1060-unit canvas. A generated
continuation fills the newly exposed left edge; it is clipped to x0–225,
with a short transition at x201–225. The original face, hat, ears, monocle,
chain, expression and main clothing pixels remain in the retained image.

All 19 native interface groups are unchanged. Both export sizes preserve
every pixel outside the portrait area, including the title, rails, deck
capacity, Sensei bar, rules, emblem and footer. The full-resolution export
is 2120×2968; the 1060×1484 display uses the original LANCZOS reduction.
Both WebPs decode identically to their corresponding PNG renders.

The original Score scan remains at
`../v3-world-games-151-200/originals/156.jpg`. The current supplied Expanded
CRD's World Games #156 entry confirms the retained once-per-game effect:
discard up to two opposing Drills during the player's Attacker Attacks
phase. No rules, rarity, deck capacity, card ID or deck-code ordering changes.

The original native SVG and artwork remain unchanged. The current batch
entry uses the corrected retained native source so a rebuild preserves this
placement. `integration-files.json` records exact before and after bytes;
historical audits pass through `tests/helpers/pre-west-kai-centering.js`.

Reproduce the corrected native source and exports with:

```sh
python tools/card-templates/v3/world-games-156-centering/build.py tools/card-templates/v3/assets/9bff1e6cf852f4cf27471778bbf42abadaa765363c07e696f6368f84bdae9ab7.png
```

The built-in image generator was used only to supply the left continuation.
Its edit brief was to translate the existing standalone West Kai scene
19.25% right, preserve size, height, drawing and colors, and extend the left
purple background and cropped shoulder. The final composition reuses the
original artwork across the rest of the portrait rather than accepting a
regenerated face. The generated asset's complete image is retained for
provenance, but only its left strip appears on the card.

Visual review covered the original scan, normal-size card, full-size export,
face/monocle alignment, shoulder continuation, both ears, hat clearance,
portrait rails and unchanged native rules. Fine original-scan details remain
limited by the retained scan's resolution; this is a placement correction.

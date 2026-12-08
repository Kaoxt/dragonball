# Arena matchup and turn flow — December 8, 2026

New games show a skippable versus intro with each player's authenticated site display name and avatar. Missing or failed avatars use the same Dragon Ball default as the site. Reconnects do not replay the intro. Opening draw animations wait until it closes; reduced motion shortens the intro and disables its movement.

The shared mat carries brush-backed names and transparent power, stage, level and anger readouts. A green scouter marks the current printed row on V3 personalities, including longer GT charts; imported cards without known geometry do not receive a guessed marker. The enlarged card uses the same marker. Full Screen stays visible. Contextual navigation-style commands replace the phase/control clutter; extra table tools are collapsed.

The current seven-step Z rules remain in effect. Draw completes the turn's three-card draw; Power Up applies PUR. Passing at Declare runs both players' private discard choices, the active player's normal rejuvenation when Combat was skipped, supported Rejuvenation powers and end-of-turn triggers, then hands over the turn. Choices persist through reconnect and Undo. Version checks reject repeated turn commands. Normal rejuvenation cannot run twice.

Anger has no free +/- control or counter API. Supported card effects apply it through the existing authoritative effect queue and level-advancement rules. Conditional effects ask for confirmation only when the condition is not yet understood by the engine. Printed target, direction, optional amount, Dragon Ball count, named discard count and alternate-amount anger clauses now have structured resolution.

This does not make every published card fully automatic. Existing complex attachments, replacement effects and unusual trigger text still need dedicated rules handlers. The inspector continues to identify printed exceptions; do not describe those cards as completely automated. Unknown continuous effects are not guessed. No card artwork or catalog metadata changes in this release.

Validation: 242 focused Node tests, 14 Chromium browser cases covering multiplayer effects, private choices/reconnect, Undo and the new flow at 320/390/844 px, plus Firefox 142 mobile/desktop layout and pass/reload checks. Syntax and Worker dry-run build pass. Production still runs the repository's normal Security checks and package publication.

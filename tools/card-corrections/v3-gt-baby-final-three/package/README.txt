Dragon Ball OCG - Baby Saga - ONLY #249, #266 and #267

Finished three-card Codex handoff. This replaces the earlier source-only ZIP.
All three are corrected and rechecked. #267 is no longer a held proof.
Latest revision: corrected #267 clothing colors; #249 and #266 are unchanged.
No other batch cards are included. No website publication occurred here.

INCLUDED
- Eight finished lossless WebPs under public/assets/cards/: regular preview
  and download for all three, plus foil preview and download for #249.
- Previews: 1060 x 1484. Downloads: 2120 x 2968.
- Three editable native SVG masters with all linked assets included under
  source/. Shared frame textures are included once. Art is raster; all card
  lettering, rules, stages, icons and frame geometry remain native SVG.
- cards.json: the three final catalog records only.
- catalog-patch.json: exact before/after property changes for only these IDs.
- release.json and technical-review.json: paths, checksums and verification.
- Preview.jpg and review/: visual checks and original print references.
- source/corrections/: the original #267 art, generated face patch and mask.

CHANGES
#249 Goku, Super Saiyan 4: includes its reviewed stance/aura/ground revision
in both regular and foil sizes. The four exports reproduce the reviewed
pixels exactly. Printed Energy attack costs 4 stages and does 20 life cards.

#266 Goku: includes its reviewed standing shout, clothing and ledge revision.
Both exports reproduce the reviewed pixels exactly. Restores the constant
power and all 17 stage values, in both the native card and catalog patch.

#267 Goku, Super Saiyan: the face now points forward with squeezed eyes and a
lower chin. Its outer hair, body, hands, scenery and native UI are retained.
The face fix is retained. The gi is blue, the waist sash white, wristbands
pink and shoes dark navy/black, with golden aura highlights. Trousers remain
yellow. The latest costume change preserves the corrected face and all UI. Printed Physical attack is AT +5 stages; Level 2, PUR 4,
cost 0 and all 17 stage values are included in the catalog patch.

FOR CODEX
Use the supplied WebPs as the canonical finished exports. No art regeneration
or full-set rerender is required. Validate checksums.sha256 before applying.

Apply only the three IDs in catalog-patch.json. For each edited property,
accept its recorded before value or a listed beforeAlternatives value; skip
if it is already at the after value. Stop and review a different value so newer edits are preserved.
Install only the eight listed image paths. Validate current image hashes
against beforeSHA256, acceptedPreviousSHA256 or the final sha256 in
release.json before replacing.
Use the supplied cache-versioned URLs. Preserve unrelated card records,
permanent deck IDs, other sets and the existing 47-card Batch 03 work.

Integrate the three cards with the repository's current revision/history
and scoped publication checks. Keep earlier audit records immutable; this
ZIP does not replace the full Batch 03 audit or its historical test chain.
Run applicable existing checks for these changes before publishing.

For editable work, open source/masters/249.svg, 266.svg or 267.svg with the
source/assets and source/art folders in place. Relative image links resolve
within this ZIP. These masters retain the native layout. The supplied site
exports also retain exact existing pixels outside the allowed correction
regions; use the finished WebPs during publication instead of rerendering
unrelated UI. The foil material and original foil renderer are included for
future edits to #249. The renderer's command-line batch main is historical;
its master(image, personality) function generates the existing finish.

VERIFICATION
All eight files decode losslessly at their expected dimensions. All six
#249/#266 exports reproduce the previous reviewed pixels. Every unrelated
pixel outside the declared correction regions is unchanged. The new #267
face was checked against the print at normal card size and full download
size. Costume colors were then corrected using the official GT reference,
with the aura retained as lighting. Face/hair pixels are unchanged by this
color revision. The three native SVGs and all their external image links are valid.

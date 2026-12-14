# Set cover art direction

Updated December 14, 2026 for the OCG set covers.

These rules apply to the illustrated set-selection covers on the Cards page. They do not change the typography or artwork of individual playable cards.

## Lettering follows each actual booster

Use each original Score booster or box as the reference for its set-name wordmark: wording, case, glyph shapes, slant, tracking, outlines, colors, line breaks, relative word sizes and prominence. The earlier equal-size, single-line title treatment is superseded. Do not force every set into the same font, cap height, width or rounded title pill.

Saiyan Saga through Cell Saga share one centered, rounded black bar in the gallery. The five outlined booster titles share a 33-unit capital height and baseline in the 848-unit cover width. The bar is 802 units wide and 75 units high, with its outer edge 41 units above the bottom. Edit the five named views in `public/assets/sets/early-cover-labels.svg` together when adjusting these dimensions. Each view retains its own wording, glyphs and border color. Later sets retain their larger illustrated wordmarks and stacked layouts. In particular, Cell Games must be noticeably larger and more elaborate than Saiyan Saga. Preserve smaller "saga" lettering where that is part of the original logo. The consistency comes from the cover proportions and presentation; it must not erase a set's identity.

The original responsive WebPs supply the cover artwork. The shared SVG contains the editable border, original outlined lettering and two masked artwork patches for the exposed edges on Saiyan and Cell. Rendered comparisons at 424 and 848 pixels wide found zero changed pixels outside the old and new label regions on all five covers.

| Cover | Booster lettering to preserve |
| --- | --- |
| Saiyan Saga | Compact title-case "Saiyan Saga Series", squared oblique lettering on a slim black bar. |
| Frieza Saga | Compact title-case "Frieza Saga Series", spaced squared oblique lettering on a slim black bar. |
| Trunks Saga | Compact title-case "Trunks Saga" with the original bold oblique lettering. |
| Androids Saga | Retain the booster’s compact technical oblique "Androids Saga" lettering. |
| Cell Saga | Single-line "Cell Saga" with the original sharp angular terminals and pointed g, on a slim black bar. |
| Cell Games Saga | Large stacked "Cell" / "Games" / smaller "saga". Black angular forward-slanted letters, white/silver outlines, pointed descenders, silver sweep and small green wreath-C emblem. |
| World Games Saga | Large stacked "World" / "Games", smaller "saga" at the lower right, black angular lettering with silver outlines and the original ringed Dragon Ball/star treatment. |
| Babidi Saga | Large "Babidi" above smaller "saga", black slanted angular lettering with silver outline over a gold sweep. |
| Majin Buu Saga | The booster wordmark is "Buu" with smaller "saga" underneath. Retain that wordmark and its black/silver/purple treatment; the site category remains Majin Buu Saga. |
| Fusion Saga | The original angular "Fusion" wordmark above smaller "saga", including the energy motif within the lettering and black/gold backing. |
| Kid Buu Saga | Smaller "kid" above dominant "Buu", with smaller "saga" beneath. Preserve its three-part hierarchy, black fill, silver-white outlines and cyan energy. |
| Promotional Cards | An original collection cover, since this category combines multiple promo releases. Do not invent an official booster wordmark for the collection. |

## Artwork and cover format

Use the existing full-color clean anime artwork unless the user selects another source. Cell Games now uses the user's Perfect Cell booster image (1000034231.webp): Cell reaches toward the viewer with a raised index finger and a smirk. This replaces the earlier Goku/Gohan/Vegeta composition. Keep the large set wordmark in the lower part without covering Cell's face. Kid Buu uses the pointing Kid Buu pose from the user's 1000034235.webp booster reference in place of Goku. Retain the approved Kid Buu lettering and pointing pose.

Place the Dragon Ball Z and Dragon Ball GT wordmarks in the section headings. The directory uses a 20:21 frame. Trunks, Fusion, Kid Buu and the four GT sets use dedicated gallery exports in `public/assets/sets/framed/`. Their characters reach the bottom edge behind the original set wordmarks. Keep the GT arms and hands inside the sides. The other sets display the lower, full-width portion of their approved covers. Preserve the approved poses and the original set lettering. Keep the section masthead area out of every tile. The abstract background uses the original set’s dark, middle and accent colors with broad diagonal ink strokes and subtle halftone. Carry the artwork to all four edges. These are flat portrait website covers, with no photographed package, wrapper folds, crimped edges, store background, retail badges, foil guarantees, price or card-count advertising. Preserve clean artwork and readable titles at mobile size. Do not stretch logos or artwork to fit a shared title metric.

Preserve source references and the individual cover revisions. Earlier release manifests remain historical evidence and must not be rewritten to imply that the former uniform titles are current guidance.

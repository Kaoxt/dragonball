# Z Hi-Tech paint repairs

Source revision `5efb0eb521c328e707cf06432a54ba471f9b062d`. The 57 current display fronts from the original Z silhouette-removal release were reviewed. The five cards below have revised display and download exports. Both finishes use these fronts. The eight opened Majin Buu faces retain their subsequently approved second portraits.

| Card | Source and extent of repair |
| --- | --- |
| Trunks #199, Trunks | Restored the continuous approved gold and purple paint from the 199 fidelity layer listed in the silhouette release's native patches. Applied the native 54-unit horizontal centering offset. Covered the obsolete art that showed through outside the older fidelity polygon, including the stray pointed hair fragment. |
| Trunks #196, Garlic Jr. | Restored the existing 196 fidelity paint in the exposed polygon to the right of the hood. |
| Trunks #192, Goku | Recovered the card's own orange paint below the removed rear face. The blend follows the rising diagonal strokes through the former cyan cutoff. |
| Saiyan #180, Piccolo | Matched a new, character-free cyan and amber paint plate to the original brushwork. Applied within the earlier background mask to remove the tiled curves and spots. |
| Saiyan #181, Gohan | Matched a new, character-free green and gold paint plate to the original brushwork. Applied within the earlier background mask to remove the repeated yellow curves and red spots. |

Each editable lossless WebP in `layers/` contains only its repair and opacity. Its position and previous published front are in `exports.json`. The matching grayscale PNG in `masks/` records the blend independently. Use the separately recorded layer at each resolution. The approved card outside the mask is the original source of every output pixel.

Run `python3 tools/card-corrections/z-hi-tech-paint-repair/verify.py` from a checkout with the previous and revised card files present. It reconstructs each result from its original decoded pixels, checks both SHA-256 hashes, image size and alpha, and counts all differences outside its allowed area.

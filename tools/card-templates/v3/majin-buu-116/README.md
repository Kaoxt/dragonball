# Majin Buu Saga #116 — Goku, Super Saiyan Ascended

Replaces the artwork-pending version of this Level 4 Hero with the user-selected illustration. The exact artwork was uniformly enlarged from 1536×1024 to 2118×1412 without redrawing, sharpening, stretching or color changes. This retains its 3:2 aspect ratio while supplying the full 1412-pixel artwork height.

The card uses the existing V3 native frame. Goku has been moved 160 native units left, with his size and vertical placement unchanged, to bring his face and torso closer to the original card's position and reveal his right fist beside the stages. The existing narrow backdrop behind the stage column stays fixed. The full standalone artwork remains uncropped in `native/assets/art-116.png`.

Title, rules, level, PUR, stage values, category, rarity and set emblem are unchanged. Both card sizes were reviewed. Pixel comparison confirms that the moved portrait retains the prior colors and linework exactly, with no changes outside the visible portrait area.

## Contents

- `display/`: 1060×1484 lossless WebP.
- `downloads/`: 2120×2968 lossless WebP, pixel-identical to the full-size PNG render.
- `native/`: outlined SVG master, all referenced raster assets, and the retained renderer.
- `references/`: exact user-approved illustration and original Score card.
- `ready-cards.json`: the single ready record for #116.
- `validation.json`: dimensions, hashes, preservation checks and review notes.

## Import

Merge only card `majin-buu-116-goku-super-saiyan-ascended` in set `majin-buu-saga` (#116). Use the included display and download files for the corresponding image sizes. Resolve their destination URLs according to the existing site catalog. Do not replace the whole set or alter any Hi-Tech card.

This package is prepared for publication; it has not been published or verified on the live website.

## Rebuild

Keep the native master and assets in their relative folders. The SVG stores text as native outlines, so font installation is unnecessary to render it. With Python, Pillow, lxml and Inkscape installed, run:

```sh
python3 native/scripts/render_v3.py native/masters/majin-buu-116-goku-super-saiyan-ascended.svg rebuilt/Goku-116.png
```

The renderer verifies the PNG and lossless WebP contain identical decoded pixels. It also writes a TIFF intermediate.

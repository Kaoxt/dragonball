"""Render the seven catalog Mastery deck covers with Inkscape, lxml and Pillow."""

from copy import deepcopy
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from lxml import etree as ET
from PIL import Image


HERE = Path(__file__).resolve().parent
DONORS = HERE.parent / "card-templates/v3/world-games-101-150"
OUTPUT = HERE.parents[1] / "public/assets/deck-covers"
SVG = "{http://www.w3.org/2000/svg}"
HREF = "{http://www.w3.org/1999/xlink}href"
STYLES = {
    "Black": "119-black-style", "Blue": "120-blue-style", "Freestyle": "126-freestyle",
    "Namekian": "139-namekian-style", "Orange": "142-orange-style",
    "Red": "147-red-style", "Saiyan": "148-saiyan-style",
}


def by_id(doc, name):
    node, = doc.xpath('//*[@id=$name]', name=name)
    return node


def apply_style(cover, style, donor):
    """Use the printed glyph, outline, and frame palette from the same card."""
    symbol_id = "red-tokui-waza-symbol" if style == "Red" else "tokui-waza-symbol"
    symbol = deepcopy(by_id(donor, symbol_id))
    glyph = by_id(cover, "glyph")
    glyph.replace(glyph[0], symbol)

    # Some marks are filled outlines and others are paths with colored strokes.
    # Preserve the printer's dark backing and add the approved enamel to the ink.
    paint = []
    for node in symbol.iter():
        for attribute in ("fill", "stroke"):
            color = node.get(attribute)
            if color and color.startswith("#") and color != "#080b0d":
                paint.append((node, attribute, color))
    ink, = {color for _, _, color in paint}
    for node, attribute, _ in paint:
        node.set(attribute, "url(#glyph-face)")
    paint[-1][0].set("filter", "url(#enamel-edge)")
    channels = bytes.fromhex(ink[1:])
    face = by_id(cover, "glyph-face")
    if paint[-1][1] == "fill":
        # The Freestyle and Red faces are each one filled outline.
        face.attrib.update({"gradientUnits": "objectBoundingBox", "x1": ".15", "y1": "0", "x2": ".8", "y2": "1"})
    for stop, shade in zip(face, (.48, .24, .14, 0, -.06, -.26), strict=True):
        target = 255 if shade >= 0 else 0
        mixed = bytes(round(value + (target - value) * abs(shade)) for value in channels)
        stop.set("stop-color", "#" + mixed.hex())

    # Reuse the actual frame filters from the texture outward, including the
    # Namekian hue adjustment and the lighter Freestyle palette.
    texture = by_id(donor, "continuous-original-background")
    palette = by_id(cover, "graphite")
    palette.remove(palette[0])
    for group in texture.iterancestors():
        reference = group.get("filter")
        if reference:
            card_filter = by_id(donor, reference.removeprefix("url(#").removesuffix(")"))
            palette.extend(deepcopy(primitive) for primitive in card_filter)
    if not len(palette):  # Red is the original, untinted texture.
        for image in cover.xpath('//*[@filter="url(#graphite)"]'):
            del image.attrib["filter"]


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as directory:
        svg = Path(directory) / "cover.svg"
        png = Path(directory) / "cover.png"
        for style, card_name in STYLES.items():
            cover = ET.parse(str(HERE / "mastery.svg"))
            if style != "Black":
                donor = ET.parse(str(DONORS / f"world-games-{card_name}-mastery.svg"))
                apply_style(cover, style, donor)
                by_id(cover, "title").text = "Freestyle Mastery" if style == "Freestyle" else f"{style} Style Mastery"
            for image in cover.iter(SVG + "image"):
                image.set(HREF, (HERE / image.get(HREF)).resolve(strict=True).as_uri())
            cover.write(str(svg), encoding="UTF-8", xml_declaration=True)
            run(["inkscape", str(svg), "--export-width=1280", f"--export-filename={png}"], check=True)
            with Image.open(png) as rendered:
                rendered.convert("RGB").save(OUTPUT / f"{style.lower()}.webp", quality=92, method=6)


if __name__ == "__main__":
    main()

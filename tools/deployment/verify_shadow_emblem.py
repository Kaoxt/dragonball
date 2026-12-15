"""Verify the reviewed Shadow Dragon exports, native front links and footer-only replacements."""
import argparse
import csv
import hashlib
import json
import math
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops
from reviewed_exports import ASSET, DIMENSIONS, XLINK, indexed, require, revision_reader


ROOT = Path(__file__).resolve().parents[2]
PACKAGE = ROOT / "tools/card-corrections/shadow-dragon-complete-emblem"


def load(name):
    return json.loads((PACKAGE / name).read_bytes())


def checked_bytes(path, digest):
    data = path.read_bytes()
    require(hashlib.sha256(data).hexdigest() == digest, str(path))
    return data


def check_native(audit, shadow, placement, emblem):
    master = (PACKAGE / audit["editableFront"]).resolve()
    require(master.is_relative_to(PACKAGE / "editable"), str(master))
    tree = ET.parse(master)
    for element in tree.iter():
        link = element.get("href") or element.get(XLINK)
        if link and not link.startswith(("#", "data:")):
            target = (master.parent / link).resolve()
            require(target.is_relative_to(PACKAGE) and target.is_file(), str(target))
    if shadow:
        image = tree.find(".//*[@id='saga-emblem']//*[@id='saga-emblem-raster']")
        require(image is not None, audit["id"])
        for key, value in placement["fileBounds"].items():
            require(math.isclose(float(image.get(key)), value, abs_tol=1e-7), audit["id"] + " " + key)
        source = master.parent / (image.get("href") or image.get(XLINK))
        require(source.read_bytes() == emblem, str(source))


def check_difference(image, path, history, evidence, scale):
    row = history[path]
    original = checked_bytes(ROOT / row["before_file"], row["before_sha256"])
    with Image.open(BytesIO(original)) as before:
        require(before.size == image.size, path)
        channels = ImageChops.difference(before.convert("RGBA"), image.convert("RGBA")).split()
        change = ImageChops.lighter(ImageChops.lighter(*channels[:2]), ImageChops.lighter(*channels[2:]))
        bounds = list(change.getbbox() or ())
        allowed = [165, 1372, 259, 1447] if scale == 1 else [329, 2745, 518, 2893]
        require(bounds == evidence["bounds"] == allowed, path + " changed outside its reviewed footer")
        count = image.width * image.height - change.histogram()[0]
        require(count == evidence["changedPixels"] and count > 0, path)


def verify(revisions=()):
    source_bytes = revision_reader(ROOT, revisions)
    audits = load("site/export-audit.json")
    patches = indexed(load("site/catalog-image-patch.json"), "id")
    history = indexed([r for r in load("integration-files.json") if r["before_encoding"] == "raw"], "path")
    evidence = indexed(load("emblem-diff.json"), "path")
    require(history.keys() == evidence.keys() and len(history) == 506, "Incomplete replacement evidence")
    placement = load("review/footer-placement.json")
    emblem = (PACKAGE / "emblems/Shadow-Dragon-Saga-Emblem.png").read_bytes()
    with Image.open(BytesIO(emblem)) as image:
        require(list(image.size) == placement["sourceSize"], "Unexpected native emblem size")
        alpha = image.getchannel("A")
        painted = alpha.point(lambda value: 255 if value > 32 else 0)
        require(list(painted.getbbox()) == placement["visiblePixels"], "Unexpected painted emblem bounds")
    with (PACKAGE / "review/Included-cards.csv").open(encoding="utf-8-sig", newline="") as stream:
        checklist = {(row["Set"], row["Number"]): row for row in csv.DictReader(stream)}
    fallback = indexed(load("site/catalog-records-if-missing.json"), "id")
    require(len(checklist) == len(audits) == len(fallback) == 333, "Incomplete review inventory")
    checked = set()
    compared = set()
    for audit in audits:
        card_id = audit["id"]
        card = fallback[card_id]
        review = checklist[card["set"], card["number"]]
        versions = audit["versions"]
        require(review["Name"] == card["name"] and int(review["Finish files"]) == len(versions), card_id)
        check_native(audit, card["set"] == "Shadow Dragon Saga", placement, emblem)
        require(set(versions) == set(patches[card_id]) - {"id"}, card_id)
        for field, proof in versions.items():
            path, digest = proof["path"], proof["sha256"]
            require(ASSET.fullmatch(path) and path not in checked, path)
            url = path.removeprefix("public") + "?v=" + digest[:12]
            require(card[field] == patches[card_id][field] == url, card_id + " " + field)
            data = source_bytes(path)
            require(hashlib.sha256(data).hexdigest() == digest, path)
            require(data[8:16] == b"WEBPVP8L", path)
            scale = DIMENSIONS[field]
            with Image.open(BytesIO(data)) as image:
                require(image.size == (1060 * scale, 1484 * scale) == tuple(proof["dimensions"]), path)
                image.load()
                if path in evidence:
                    require(history[path]["after_sha256"] == digest, path)
                    check_difference(image, path, history, evidence[path], scale)
                    compared.add(path)
            checked.add(path)
    require(len(checked) == 786 and compared == evidence.keys(), "Incomplete export audit")
    print(f"Verified {len(audits)} cards, {len(checked)} lossless exports and {len(compared)} footer-only image replacements.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", action="append", default=[])
    verify(parser.parse_args().before)

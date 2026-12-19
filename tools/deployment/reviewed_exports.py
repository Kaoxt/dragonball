"""Check a combined GT release against its card inventory, source artwork and published catalog."""
import csv
import gzip
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageChops

DIMENSIONS = {"image": 1, "downloadImage": 2, "foilImage": 1, "foilDownloadImage": 2}
ASSET = re.compile(r"public/assets/cards/(?:downloads/)?(?:foil/)?[a-z0-9-]+\.webp")
XLINK = "{http://www.w3.org/1999/xlink}href"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def indexed(rows, key):
    result = {row[key]: row for row in rows}
    require(len(result) == len(rows), "Duplicate " + key)
    return result


def revision_reader(root, revisions):
    """Read release bytes and verify each historical transition, newest first."""
    histories = [indexed(json.loads((root / file).read_bytes()), "path") for file in revisions]
    def source_bytes(path):
        data = (root / path).read_bytes()
        for history in histories:
            if path not in history:
                continue
            row = history[path]
            require(hashlib.sha256(data).hexdigest() == row["after_sha256"], "Incorrect subsequent revision for " + path)
            data = (root / row["before_file"]).read_bytes()
            if row["before_encoding"] == "gzip":
                data = gzip.decompress(data)
            require(hashlib.sha256(data).hexdigest() == row["before_sha256"], "Incorrect previous revision for " + path)
        return data
    return source_bytes


def verify_reviewed_exports(root, package, revisions=()):
    source_bytes = revision_reader(root, revisions)
    package = Path(package).resolve()
    read = lambda file: json.loads((package / file).read_bytes())
    patches = indexed(read("site/catalog-image-patch.json"), "id")
    records = indexed(read("site/catalog-records-if-missing.json"), "id")
    audits = indexed(read("site/export-audit.json"), "id")
    old_files = indexed(read("integration-files.json"), "path")
    source = source_bytes("public/cards/catalog.js").decode()
    catalog = indexed(json.loads(source.removeprefix("export const catalog = ").strip().removesuffix(";")), "id")
    require(patches.keys() == records.keys() == audits.keys(), "Inconsistent card identities")
    with (package / "review/Included-cards.csv").open(encoding="utf-8-sig", newline="") as inventory:
        checklist = {(row["Set"], row["Card number"]): row for row in csv.DictReader(inventory)}
    require(len(checklist) == len(audits), "Wrong number of entries in the review checklist")
    corrections = indexed([json.loads(file.read_bytes()) for file in (package / "checks").glob("*.json")], "card")
    require(corrections.keys() <= audits.keys(), "Correction refers to an unknown card")
    checked = set()
    for card_id, audit in audits.items():
        card, patch = catalog[card_id], patches[card_id]
        version = audit["versions"]
        row = checklist[card["set"], card["number"]]
        require(row["Card name"] == card["name"] and int(row["Site images"]) == len(version), card_id)
        require(set(version) in ({"image", "downloadImage"}, set(DIMENSIONS)), card_id + " lacks a finish or size")
        require(set(patch) == set(version) | {"id"}, card_id + " has an unreviewed field")
        require(audit["hiTech"] == (card["rarity"] == "Hi-Tech"), card_id + " has the wrong card type")
        master = (package / audit["editableFront"]).resolve()
        require(row["Editable front"] == audit["editableFront"] and master.is_relative_to(package / "editable"), card_id)
        for el in ET.parse(master).iter():
            link = el.get("href") or el.get(XLINK)
            if link and not link.startswith(("data:", "#")):
                asset = (master.parent / link).resolve()
                require(asset.is_relative_to(package) and asset.is_file(), card_id + " missing " + link)
        fix = corrections.get(card_id)
        if fix:
            require(set(fix["versions"]) == set(version), card_id + " has incomplete correction evidence")
            for proof in fix["verification"]:
                require(proof["changed_pixels_outside_art"] == 0, card_id + " has changes beyond the artwork")
        for field, proof in version.items():
            path, digest = proof["path"], proof["sha256"]
            url = path.removeprefix("public") + "?v=" + digest[:12]
            require(ASSET.fullmatch(path) and path not in checked and re.fullmatch("[a-f0-9]{64}", digest), card_id)
            require(card[field] == records[card_id][field] == patch[field] == url, card_id + " " + field)
            if fix:
                info = fix["versions"][field]
                require((path, digest, proof["dimensions"]) == (info["path"], info["after"], info["dimensions"]), card_id)
            data = source_bytes(path)
            require(hashlib.sha256(data).hexdigest() == digest and data[8:16] == b"WEBPVP8L", path)
            scale = DIMENSIONS[field]
            dims = (1060 * scale, 1484 * scale)
            with Image.open(BytesIO(data)) as image:
                require(image.size == dims == tuple(proof["dimensions"]), path + " has wrong dimensions")
                image.load()
                if path in old_files and card.get("gtHiTech", {}).get("inherit", {}).get("power"):
                    prior = old_files[path]
                    blob = (root / prior["before_file"]).read_bytes()
                    require(hashlib.sha256(blob).hexdigest() == prior["before_sha256"] and digest == prior["after_sha256"], path)
                    box = card["gtHiTech"]["render"]["power"]
                    bounds = tuple(round(n * scale) for n in (box["x"], box["y"], box["x"] + box["width"], box["y"] + box["height"]))
                    with Image.open(BytesIO(blob)) as before:
                        diff = ImageChops.difference(image.crop(bounds).convert("RGB"), before.crop(bounds).convert("RGB"))
                        require(diff.getbbox() is None, path + " changed an inherited power panel")
            checked.add(path)
    print(f"Verified {len(audits)} card IDs, {len(checked)} lossless exports, {len(corrections)} correction reports and all editable links.")

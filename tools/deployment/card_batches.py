"""Prepare and verify bounded, append-only card publications.

The reviewed package is an input, not a review produced by this tool. Its card
records, native-master hashes and export hashes must already be approved.
"""

import argparse
import hashlib
import json
import posixpath
import re
import runpy
import subprocess
import sys
import xml.etree.ElementTree as ET
from io import BytesIO
from pathlib import Path

INDEX = "tools/card-batches/index.json"
PREFIX = "tools/card-batches/"
CATALOG = "public/cards/catalog.js"
IDS = "public/decks/code-card-ids.js"
MODULES = {CATALOG: "catalog", IDS: "codeCardIds"}
EXTENSIONS = {".json", ".svg", ".png", ".webp", ".jpg", ".jpeg", ".md", ".txt"}
FIELDS = {"image": (1, "", ""), "downloadImage": (2, "downloads/", ""),
          "foilImage": (1, "foil/", "-foil"), "foilDownloadImage": (2, "downloads/foil/", "-foil")}
INSPECT_RULES = runpy.run_path(str(Path(__file__).resolve().parents[1] / "check_card_type_references.py"))["inspect_json"]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args, **kwargs):
    return subprocess.check_output(["git", *args], stderr=subprocess.PIPE, **kwargs)


def safe_path(path):
    require(isinstance(path, str) and re.fullmatch(r"[A-Za-z0-9_.\-/]+", path)
            and not path.startswith("/") and all(p not in ("", ".", "..") for p in path.split("/")),
            "Invalid package path")
    return path


def decode(data, path):
    if path in MODULES:
        # These modules are data only; never evaluate JavaScript from a package.
        pattern = rb"\s*(?://[^\n]*\n\s*)*export const " + MODULES[path].encode() + rb" = (\[.*\]);\s*"
        match = re.fullmatch(pattern, data, re.S)
        require(match, "Unrecognized data module: " + path)
        data = match[1]
    return json.loads(data)


def module_bytes(rows, path):
    prefix = b""
    if path == IDS:
        prefix = b"// Permanent DBO1 card IDs. Append new IDs only; never reorder, remove, or reuse a position.\n"
    return prefix + ("export const " + MODULES[path] + " = " + json.dumps(rows, ensure_ascii=False, indent=2) + ";\n").encode()


def unique(rows, key=None):
    values = [r[key] for r in rows] if key else rows
    require(len(values) == len(set(values)), "Duplicate card or package entry")
    return set(values)


def tree(commit):
    records = {}
    for row in git("ls-tree", "-r", "-z", commit).split(b"\0"):
        if row:
            meta, path = row.split(b"\t", 1)
            mode, kind, oid = meta.decode().split()
            records[path.decode()] = (mode, kind, oid)
    return records


def read_git(commit, path):
    safe_path(path)
    return git("show", f"{commit}:{path}")


def prefetch(oids):
    # Partial checkouts fetch the batch in one negotiation, not one image at a time.
    partial = subprocess.run(["git", "config", "--bool", "--get", "remote.origin.promisor"], capture_output=True, text=True)
    if oids and partial.stdout.strip() == "true":
        git("-c", "fetch.negotiationAlgorithm=noop", "fetch", "--quiet", "--no-write-fetch-head", "--no-tags",
            "--refmap=", "--filter=blob:none", "--stdin", "origin", input=("\n".join(sorted(set(oids))) + "\n").encode())


def file_record(path, data):
    return {"path": path, "sha256": sha(data), "bytes": len(data)}


def check_file(record, read):
    path = safe_path(record["path"])
    data = read(path)
    require(type(record.get("bytes")) is int and len(data) == record["bytes"] and sha(data) == record.get("sha256"),
            "Package checksum differs: " + path)
    return data


def master_links(path, data):
    require(b"<!DOCTYPE" not in data.upper() and b"<!ENTITY" not in data.upper(), "Unsupported native XML declaration")
    root = ET.fromstring(data)
    require(root.tag.rsplit("}", 1)[-1] == "svg", "Expected an SVG master")
    links = set()
    for el in root.iter():
        tag = el.tag.rsplit("}", 1)[-1]
        require(tag not in ("script", "foreignObject", "text"), "Native masters must retain outlined, static artwork")
        for key, value in el.attrib.items():
            require(not key.lower().startswith("on"), "Unexpected native event handler")
            if key.rsplit("}", 1)[-1] == "href":
                if value.startswith("#") or value.startswith(("data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,")):
                    continue
                require(":" not in value and not value.startswith("/") and "?" not in value, "External native dependency")
                target = posixpath.normpath(posixpath.join(posixpath.dirname(path), value.split("#", 1)[0]))
                links.add(safe_path(target))
            # Local paint-server references are safe; external CSS URLs are not.
            for url in re.findall(r"url\(\s*['\"]?([^)'\"]+)", value):
                require(url.startswith("#"), "External native paint dependency")
        if tag == "style":
            text = el.text or ""
            require("@import" not in text and all(u.startswith("#") for u in re.findall(r"url\(\s*['\"]?([^)'\"]+)", text)),
                    "External native stylesheet dependency")
    return links


def validate_review(review, directory):
    require(review.get("schema") == 1 and isinstance(review.get("cards"), list) and 1 <= len(review["cards"]) <= 50,
            "A card batch must contain 1–50 reviewed cards")
    unique([r["card"] for r in review["cards"]], "id")
    exports = set()
    for row in review["cards"]:
        c = row["card"]
        require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)+", c.get("id", "")), "Invalid new card ID")
        for field in ("name", "number", "set", "type", "style", "source"):
            require(isinstance(c.get(field), str) and c[field].strip(), "Missing reviewed card field: " + field)
        require(c["status"] == "Ready" and c["templateVersion"] == 3, "Only ready V3 cards can use a batch publication")
        require(c["type"] not in ("Combat", "Event Combat", "Non-Combat", "Non-Combat Drill"), "Legacy public card type")
        blank_reason = row.get("blankPowerReason")
        require(isinstance(c.get("rules"), str) and (c["rules"].strip() or isinstance(blank_reason, str) and blank_reason.strip()), "Missing reviewed power")
        findings = [list(f) for f in INSPECT_RULES(c)]
        terminology = row.get("terminologyReview")
        if findings:
            require(isinstance(terminology, dict) and terminology.get("rules") == c["rules"]
                    and terminology.get("findings") == findings and isinstance(terminology.get("resolution"), str)
                    and terminology["resolution"].strip(), "New legacy references need an exact semantic review")
        else:
            require(terminology is None, "Stale terminology review")
        require(c["type"] not in ("Main Personality", "Personality") or c.get("level") is not None, "Missing reviewed Personality level")
        if c.get("level") is not None:
            require(type(c["level"]) is int and 1 <= c["level"] <= 5, "Invalid reviewed Personality level")
            hi = c.get("gtHiTech")
            if hi:
                stages, inherit = hi["stages"], hi["inherit"]
                require(hi.get("verified") is True and len(stages) == 17 and stages[-1] == 0, "Unverified GT Hi-Tech stages")
                blanks = inherit["stages"]
                require(isinstance(blanks, list) and all(type(i) is int and 0 <= i < 6 for i in blanks)
                        and len(set(blanks)) == len(blanks), "Invalid inherited stage positions")
                require(all((s is None if i in blanks else type(s) is int and s >= 0) for i, s in enumerate(stages)),
                        "Inherited and printed stages disagree")
                require(type(inherit["pur"]) is bool and type(inherit["power"]) is bool, "Invalid inherited fields")
                require(c.get("pur") is None if inherit["pur"] else type(c.get("pur")) is int and c["pur"] >= 0, "GT PUR differs")
                require(hi["power"]["rules"] == c["rules"] and (not inherit["power"] or c["rules"] == ""), "GT power differs")
            else:
                require(type(c.get("pur")) is int and c["pur"] >= 0, "Missing reviewed Personality PUR")
                stages = c.get("powerStages")
                require(isinstance(stages, list) and len(stages) in (11, 17) and stages[-1] == 0,
                        "Missing reviewed Personality stages")
                require(all(type(s) is int and s >= 0 or s == "Z" for s in stages), "Invalid reviewed stage value")
                require(c.get("powerLevels") == list(reversed(stages)), "Arena stage order differs from the reviewed card")
        if c.get("gtBacker"):
            backer = c["gtBacker"]
            require(backer.get("verified") is True and type(backer.get("pur")) is int and backer["pur"] >= 0,
                    "Unverified GT Backer PUR")
            require(isinstance(backer.get("stages"), list) and len(backer["stages"]) == 6
                    and all(type(s) is int and s >= 0 for s in backer["stages"]), "Invalid Backer stages")
        require(safe_path(row["master"]).startswith(directory + "/") and row["master"].endswith(".svg"), "Master must be retained in its batch")
        require(re.fullmatch(r"[a-f0-9]{64}", row.get("masterSHA256", "")), "Missing reviewed master checksum")
        require(isinstance(row.get("evidence"), list) and row["evidence"], "Missing original-card/CRD review evidence")
        for evidence in row["evidence"]:
            require(safe_path(evidence["path"]).startswith(directory + "/"), "Review evidence must be retained in its batch")
        fields = {f for f in FIELDS if f in c}
        require(fields in ({"image", "downloadImage"}, set(FIELDS)), "Both display and download variants are required")
        require(isinstance(row.get("exports"), list) and len(row["exports"]) == len(fields)
                and {e["field"] for e in row["exports"]} == fields, "Every display/download variant needs a reviewed export")
        dims = (c.get("width"), c.get("height"))
        require(dims in ((1060, 1484), (1484, 1060)), "Invalid display dimensions")
        for export in row["exports"]:
            field = export["field"]
            scale, subdirectory, suffix = FIELDS[field]
            path = "public/assets/cards/" + subdirectory + c["id"] + suffix + ".webp"
            require(export["path"] == path and path not in exports, "Duplicate or noncanonical card image")
            exports.add(path)
            require((export["width"], export["height"]) == tuple(x * scale for x in dims), "Export dimensions disagree")
            require(re.fullmatch(r"[a-f0-9]{64}", export.get("sha256", "")), "Missing reviewed export checksum")
            require(c[field] == path[6:] + "?v=" + export["sha256"][:12], "Image revision differs from the reviewed export")
    return exports


def check_assets(review, records, read, directory):
    from PIL import Image
    files = {r["path"]: r for r in records}
    require(len(files) == len(records), "Duplicate source dependency")
    assets = {}
    # Check every retained source and evidence file, including dependencies outside
    # the package. Never regenerate a master or recompress a published image.
    for record in records:
        data = check_file(record, read)
        if record["path"].endswith(".svg"):
            require(master_links(record["path"], data) <= files.keys(), "Unlisted native dependency")
    for row in review["cards"]:
        require(row["master"] in files and files[row["master"]]["sha256"] == row["masterSHA256"], "Reviewed master differs")
        for evidence in row["evidence"]:
            require(evidence["path"] in files and files[evidence["path"]] == evidence, "Reviewed evidence differs")
        for export in row["exports"]:
            data = check_file(export, read)
            require(len(data) <= 25 * 1024 * 1024 and len(data) > 25 and data[8:16] == b"WEBPVP8L", "Expected a lossless WebP")
            with Image.open(BytesIO(data)) as image:
                require(image.size == (export["width"], export["height"]), "Decoded image dimensions differ")
                image.load()
            assets[export["path"][6:]] = {"sha256": export["sha256"], "key": "sha256/" + export["sha256"] + ".webp", "size": len(data)}
    return assets


def validate_additions(before, before_ids, review, current, current_ids):
    additions = [row["card"] for row in review["cards"]]
    old_ids = unique(before, "id")
    unique(before_ids)
    require(not old_ids.intersection(c["id"] for c in additions), "The new-card batch modifies an existing identity")
    require(current == before + additions, "Existing card data changed or the batch is incomplete")
    require(current_ids == before_ids + [c["id"] for c in additions], "Permanent deck IDs must append in batch order")
    unique(current, "id")
    unique(current_ids)
    # The application checks also exercise actual routes. Catch duplicate printed
    # identities here before downloading any image files.
    def printed_key(c):
        number = str(c["number"]).casefold()
        return (c["set"], c.get("subset"), str(int(number)) if number.isdecimal() else number)
    old_keys = {printed_key(c) for c in before}
    new_keys = [printed_key(c) for c in additions]
    require(len(set(new_keys)) == len(new_keys) and not old_keys.intersection(new_keys), "Duplicate printed card number")


def manifest_path(value):
    require(isinstance(value, str) and re.fullmatch(r"tools/card-batches/[a-z0-9]+(?:-[a-z0-9]+)*/manifest\.json", value), "Invalid batch manifest path")
    return value


def verify(before, after, audit_path, report_path):
    require(all(re.fullmatch(r"[a-f0-9]{40}", c) for c in (before, after)), "Invalid source commit")
    audit = json.loads(Path(audit_path).read_bytes())
    require(audit["sourceCommit"] == before, "Wrong verified baseline")
    old_tree, new_tree = tree(before), tree(after)
    changed = {p for p in old_tree.keys() | new_tree.keys() if old_tree.get(p) != new_tree.get(p)}
    require(INDEX in changed, "No new card-batch manifest")
    old_index = json.loads(read_git(before, INDEX))
    index = json.loads(read_git(after, INDEX))
    require(isinstance(index, list) and index[:-1] == old_index and len(index) == len(old_index) + 1, "Batch history must append exactly one release")
    unique(index)
    path = manifest_path(index[-1])
    directory = posixpath.dirname(path)
    require(path not in old_tree, "An existing batch was rewritten")
    manifest = json.loads(read_git(after, path))
    require(manifest["schema"] == 1 and manifest["review"] == directory + "/review.json", "Invalid batch manifest")
    review = json.loads(read_git(after, manifest["review"]))
    image_paths = validate_review(review, directory)
    own = {r["path"] for r in manifest["files"] if r["path"].startswith(directory + "/")}
    require(all(p.startswith(directory + "/") and Path(p).suffix in EXTENSIONS for p in own), "Unsupported package source")
    history = manifest["history"]
    require(len(history) == 2 and {h["path"] for h in history} == {CATALOG, IDS}, "Incomplete catalog history")
    snapshots = {h["before_file"] for h in history}
    require(all(p.startswith(directory + "/before/") for p in snapshots) and len(snapshots) == 2, "Invalid catalog snapshot")
    require(own.isdisjoint(snapshots | {path}) and manifest["review"] in own, "Invalid package inventory")
    expected = own | snapshots | image_paths | {INDEX, path, CATALOG, IDS}
    require(changed == expected, "The release also changes unrelated files or omits batch files")
    for p in changed:
        require(new_tree.get(p, ())[:2] == ("100644", "blob"), "Deleted file or unsupported file mode")
        if p not in (INDEX, CATALOG, IDS):
            require(p not in old_tree, "An existing image, source, or batch was overwritten")
        else:
            require(old_tree[p][:2] == new_tree[p][:2], "File-mode change")
    # Dependencies may use immutable shared native assets, but cannot change them.
    for f in manifest["files"]:
        p = safe_path(f["path"])
        require(new_tree.get(p, ())[:2] == ("100644", "blob"), "Missing source dependency")
        if p not in own:
            require(p.startswith(("tools/card-templates/", "tools/card-corrections/", PREFIX)) and old_tree.get(p) == new_tree[p]
                    and Path(p).suffix in EXTENSIONS, "Unverified shared source dependency")
    prefetch([new_tree[p][2] for p in expected | {r["path"] for r in manifest["files"]}])
    read = lambda p: read_git(after, p)
    for h in history:
        original = read_git(before, h["path"])
        require(h["before_encoding"] == "raw" and sha(original) == h["before_sha256"] and original == read(h["before_file"])
                and sha(read(h["path"])) == h["after_sha256"], "Broken catalog history")
    validate_additions(decode(read_git(before, CATALOG), CATALOG), decode(read_git(before, IDS), IDS), review,
                       decode(read(CATALOG), CATALOG), decode(read(IDS), IDS))
    assets = check_assets(review, manifest["files"], read, directory)
    require(not assets.keys() & audit["manifest"]["assets"].keys(), "Existing verified image was replaced")
    Path(report_path).write_text(json.dumps({"count": len(review["cards"]), "assets": assets, "kind": "new-cards"}))


def prepare(review_path, root):
    review_path = safe_path(review_path)
    directory = posixpath.dirname(review_path)
    path = manifest_path(directory + "/manifest.json")
    require(review_path == directory + "/review.json", "Use tools/card-batches/<batch>/review.json")
    require(not (root / path).exists(), "This batch has already been prepared")
    before = git("rev-parse", "HEAD").decode().strip()
    baseline = tree(before)
    read = lambda p: (root / safe_path(p)).read_bytes()
    for p in (CATALOG, IDS, INDEX):
        require(read(p) == read_git(before, p), "Commit other work before preparing a card batch: " + p)
    review = json.loads(read(review_path))
    image_paths = validate_review(review, directory)
    cards = decode(read(CATALOG), CATALOG)
    ids = decode(read(IDS), IDS)
    additions = [row["card"] for row in review["cards"]]
    current = cards + additions
    current_ids = ids + [c["id"] for c in additions]
    validate_additions(cards, ids, review, current, current_ids)
    own = {p.relative_to(root).as_posix() for p in (root / directory).rglob("*") if p.is_file()}
    require(all(not (root / p).is_symlink() and Path(p).suffix in EXTENSIONS and p not in baseline for p in own),
            "A batch must contain new data files only")
    require(all(p not in baseline for p in image_paths), "Existing card image would be overwritten")
    dependencies = set(own)
    pending = list(own)
    while pending:
        p = pending.pop()
        if p.endswith(".svg"):
            for linked in master_links(p, read(p)) - dependencies:
                require(not (root / linked).is_symlink() and linked.startswith(("tools/card-templates/", "tools/card-corrections/", PREFIX)), "Invalid linked source")
                require(linked in own or linked in baseline and sha(read(linked)) == sha(read_git(before, linked)), "Uncommitted native dependency")
                dependencies.add(linked)
                pending.append(linked)
    files = [file_record(p, read(p)) for p in sorted(dependencies)]
    check_assets(review, files, read, directory)
    history = []
    planned = {}
    for p, rows in ((CATALOG, current), (IDS, current_ids)):
        prior = read(p)
        fresh = module_bytes(rows, p)
        snapshot = directory + "/before/" + posixpath.basename(p)
        require(not (root / snapshot).exists(), "History snapshot already exists")
        planned[snapshot] = prior
        planned[p] = fresh
        history.append({"path": p, "before_file": snapshot, "before_encoding": "raw", "before_sha256": sha(prior), "after_sha256": sha(fresh)})
    manifest = {"schema": 1, "review": review_path, "files": files, "history": history}
    index = json.loads(read(INDEX))
    require(path not in index, "Batch already registered")
    planned[path] = (json.dumps(manifest, indent=2) + "\n").encode()
    planned[INDEX] = (json.dumps(index + [path], indent=2) + "\n").encode()
    # Complete all validations before changing catalog/deck data.
    for p, data in planned.items():
        target = root / p
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    print(f"Prepared {len(additions)} cards. Commit the package, exports, catalog, deck IDs, and batch index together.")


def read_before_batches(path, root):
    data = (root / safe_path(path)).read_bytes()
    for entry in reversed(json.loads((root / INDEX).read_bytes())):
        manifest = json.loads((root / manifest_path(entry)).read_bytes())
        for h in manifest["history"]:
            if h["path"] == path:
                require(sha(data) == h["after_sha256"], "Historical catalog has unrecorded changes")
                data = (root / safe_path(h["before_file"])).read_bytes()
                require(h["before_encoding"] == "raw" and sha(data) == h["before_sha256"], "Historical snapshot checksum differs")
    return data


def catalog_review_overrides(root):
    """Share the exact package's blank-power and terminology reviews with full QA."""
    images, exceptions = {}, {}
    read = lambda p: (root / safe_path(p)).read_bytes()
    for entry in json.loads(read(INDEX)):
        manifest_path(entry)
        manifest = json.loads(read(entry))
        files = {r["path"]: r for r in manifest["files"]}
        review = json.loads(check_file(files[manifest["review"]], read))
        validate_review(review, posixpath.dirname(entry))
        for row in review["cards"]:
            c = row["card"]
            if c["rules"] and not row.get("terminologyReview"):
                continue
            require(files[row["master"]]["sha256"] == row["masterSHA256"], "Reviewed master differs")
            check_file(files[row["master"]], read)
            for evidence in row["evidence"]:
                require(files[evidence["path"]] == evidence, "Reviewed evidence differs")
                check_file(evidence, read)
            if not c["rules"]:
                require(c["id"] not in images, "Duplicate blank-power review")
                images[c["id"]] = c["image"]
            if row.get("terminologyReview"):
                require(c["id"] not in exceptions, "Duplicate terminology review")
                exceptions[c["id"]] = row["terminologyReview"]
    return images, exceptions


def verify_all(root):
    """Full audits recheck every package, including the complete append-only chain."""
    index = json.loads((root / INDEX).read_bytes())
    unique(index)
    read = lambda p: (root / safe_path(p)).read_bytes()
    catalog = decode(read_before_batches(CATALOG, root), CATALOG)
    ids = decode(read_before_batches(IDS, root), IDS)
    count = 0
    for path in index:
        manifest_path(path)
        directory = posixpath.dirname(path)
        manifest = json.loads(read(path))
        require(manifest["schema"] == 1 and manifest["review"] == directory + "/review.json", "Invalid retained batch")
        review = json.loads(read(manifest["review"]))
        validate_review(review, directory)
        check_assets(review, manifest["files"], read, directory)
        snapshots = {h["path"]: h for h in manifest["history"]}
        require(set(snapshots) == {CATALOG, IDS}, "Incomplete retained history")
        require(decode(read(snapshots[CATALOG]["before_file"]), CATALOG) == catalog
                and decode(read(snapshots[IDS]["before_file"]), IDS) == ids, "Broken batch order")
        next_catalog = catalog + [r["card"] for r in review["cards"]]
        next_ids = ids + [r["card"]["id"] for r in review["cards"]]
        validate_additions(catalog, ids, review, next_catalog, next_ids)
        catalog, ids = next_catalog, next_ids
        count += len(review["cards"])
    require(catalog == decode(read(CATALOG), CATALOG) and ids == decode(read(IDS), IDS), "Unreviewed card additions or changes")
    print(f"Verified {len(index)} card batches ({count} cards).")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("prepare")
    p.add_argument("review")
    v = sub.add_parser("verify")
    for name in ("before", "after", "audit", "report"):
        v.add_argument(name)
    sub.add_parser("verify-all")
    args = parser.parse_args()
    root = Path.cwd()
    if args.command == "prepare":
        prepare(args.review, root)
    elif args.command == "verify":
        verify(args.before, args.after, args.audit, args.report)
    else:
        verify_all(root)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, IndexError, ET.ParseError, subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)

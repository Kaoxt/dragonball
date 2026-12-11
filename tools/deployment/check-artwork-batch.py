"""Verify append-only artwork corrections to existing GT fronts against an audited Git tree."""
import hashlib
import json
import posixpath
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

ACTIVE = "tools/card-corrections/v3-gt-published-art/active.json"
HISTORY = "tools/card-corrections/v3-gt-published-art/integration-files.json"
CATALOG = "public/cards/catalog.js"
VARIANTS = {"public/cards/super-17-001-050-artwork-variants.json", "public/cards/super-17-051-100-artwork-variants.json"}
FIELDS = {"image": (1, ""), "downloadImage": (2, "downloads/")}
ART_IDS = {"card-illustration", "stage-gap-illustration"}
XLINK = "{http://www.w3.org/1999/xlink}href"
SVG = "{http://www.w3.org/2000/svg}"

def require(value, message):
    if not value:
        raise ValueError(message)

def git(*args, **kwargs):
    return subprocess.check_output(["git", *args], stderr=subprocess.PIPE, **kwargs)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def object_bytes(commit, path):
    return git("show", f"{commit}:{path}")

def decode(data, path):
    if path == CATALOG:
        opening = b"export const catalog = "
        require(data.startswith(opening) and data.rstrip().endswith(b"];"), "Unrecognized catalog module")
        data = data[len(opening):].rstrip()[:-1]
    return json.loads(data)

def indexed(rows, key):
    require(isinstance(rows, list), "Invalid record list")
    result = {row[key]: row for row in rows}
    require(len(rows) == len(result), "Duplicate record in artwork history")
    return result

def inspect_images(old, new, info, scale, foil_mask=None):
    from PIL import Image, ImageChops
    from io import BytesIO
    require(len(new) == info["bytes"] and digest(new) == info["sha256"] and digest(old) == info["previous"], "Image checksum differs")
    require(len(new) > 25 and new[8:16] == b"WEBPVP8L", "Expected a lossless WebP")
    dims = (1060 * scale, 1484 * scale)
    with Image.open(BytesIO(old)) as base, Image.open(BytesIO(new)) as edited:
        require(base.size == edited.size == dims == (info["width"], info["height"]), "Card dimensions changed")
        difference = ImageChops.difference(base.convert("RGBA"), edited.convert("RGBA"))
        channels = difference.split()
        changed = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), ImageChops.lighter(channels[2], channels[3]))
        bounds = changed.getbbox()
        require(bounds and list(bounds) == info["bounds"], "Incorrect changed-pixel bounds")
        left, top, right, bottom = bounds
        require(left >= 14*scale and top >= 146*scale and right <= 1047*scale and bottom <= 852*scale, "Pixels changed outside the illustration")
        count = dims[0]*dims[1] - changed.histogram()[0]
        require(count == info["changedPixels"] and info["changedOutsideIllustration"] == 0, "Incorrect changed-pixel count")
        if foil_mask:
            from PIL import ImageDraw
            require(foil_mask["space"] == "art window, normalized" and
                    foil_mask["falloff"] == "smoothstep from 0.83 to 1.55 radii", "Unknown foil mask geometry")
            support = Image.new("L", dims)
            draw = ImageDraw.Draw(support)
            for cx, cy, rx, ry in foil_mask["ellipses_cx_cy_rx_ry"]:
                # Include edge samples when rasterizing the normalized falloff at either resolution.
                x, y = (14 + cx * 1033) * scale, (146 + cy * 706) * scale
                w, h = rx * 1.55 * 1033 * scale + 2, ry * 1.55 * 706 * scale + 2
                draw.ellipse((x-w, y-h, x+w, y+h), fill=255)
            require(not ImageChops.subtract(changed, support).getbbox(), "Changed pixels outside the foil mask")


def verify_image_patch(package, revisions=()):
    """Audit a reviewed catalog-image-patch handoff against its retained original exports."""
    root = Path(__file__).resolve().parents[2]
    package = Path(package).resolve()
    read = lambda path: json.loads((package / path).read_bytes())
    histories = [indexed(json.loads(Path(file).read_bytes()), "path") for file in revisions]
    def source_bytes(path):
        data = (root / path).read_bytes()
        for history in histories:
            if path not in history:
                continue
            import gzip
            row = history[path]
            require(digest(data) == row["after_sha256"], "Incorrect subsequent revision for " + path)
            data = (root / row["before_file"]).read_bytes()
            if row["before_encoding"] == "gzip":
                data = gzip.decompress(data)
            require(digest(data) == row["before_sha256"], "Incorrect previous revision for " + path)
        return data
    patches = indexed(read("site/catalog-image-patch.json"), "id")
    proof = read("verification.json")
    cards = indexed(proof["cards"], "id")
    assets = indexed(read("site/asset-files.json"), "source")
    masks = read("native/foil-face-masks.json")
    require(cards.keys() == patches.keys(), "Review and catalog patch IDs differ")
    require(proof["summary"] == {"cards": len(cards), "exported_files": len(assets),
            "outside_allowed_area_changed_pixels": 0}, "Incorrect review totals")
    catalog = indexed(decode(source_bytes(CATALOG), CATALOG), "id")
    sizes = {"image": 1, "foilImage": 1, "downloadImage": 2, "foilDownloadImage": 2}
    checked_paths = set()
    for card_id, patch in patches.items():
        card, review = catalog[card_id], cards[card_id]
        fields = patch["fields"]
        require(fields.keys() == review["asset_checks"].keys(), card_id + ": inconsistent fields")
        require(bool("image" in fields) == bool("downloadImage" in fields) and
                bool("foilImage" in fields) == bool("foilDownloadImage" in fields), card_id + ": missing size")
        require(masks.get(card_id) == review.get("editable_foil_mask"), card_id + ": inconsistent foil mask")
        for key, correction in fields.items():
            try:
                evidence = review["asset_checks"][key]
                source = evidence["source"]
                asset = assets[source]
                old_url, new_url = correction["before"], correction["after"]
                before, after = correction["before_sha256"], correction["after_sha256"]
                for url, checksum in [(old_url, before), (new_url, after)]:
                    require(re.fullmatch(r"/assets/cards/(?:downloads/)?(?:foil/)?[a-zA-Z0-9_-]+\.webp\?v=[a-f0-9]{12}", url)
                            and re.fullmatch(r"[a-f0-9]{64}", checksum) and url.endswith("?v=" + checksum[:12]), "Invalid versioned asset")
                require(card[key] == new_url and source == "public" + new_url.split("?")[0] and
                        source == "public/" + asset["destination"] and source not in checked_paths, "Incorrect live asset mapping")
                require((asset["id"], asset["field"], asset["sha256"]) == (card_id, key, after) and
                        (evidence["prior_sha256"], evidence["sha256"]) == (before, after), "Conflicting asset evidence")
                info = {"bytes": asset["bytes"], "previous": before, "sha256": after, "width": evidence["width"],
                        "height": evidence["height"], "bounds": evidence["bounds"], "changedPixels": evidence["changed_pixels"],
                        "changedOutsideIllustration": evidence["pixels_changed_outside_allowed_area"]}
                old = source_bytes("public" + old_url.split("?")[0])
                inspect_images(old, source_bytes(source), info, sizes[key], masks.get(card_id))
                checked_paths.add(source)
            except (ValueError, KeyError, OSError) as error:
                raise ValueError(f"{card_id} {key}: {error}") from error
        if review.get("master"):
            master = package / review["master"]
            art = package / review["illustration"]
            require(master.is_relative_to(package / "native") and art.is_file(), card_id + ": native source missing")
            if review.get("art_sha256"):
                require(digest(art.read_bytes()) == review["art_sha256"], card_id + ": artwork checksum differs")
            for el in ET.parse(master).iter():
                href = el.get(XLINK) or el.get("href")
                if href and not href.startswith(("#", "data:")):
                    linked = (master.parent / href).resolve()
                    require(linked.is_relative_to(package / "native") and linked.is_file(), card_id + ": missing " + href)
    require(checked_paths == assets.keys(), "Unused or missing image exports")
    print(f"Verified {len(cards)} card IDs, {len(assets)} lossless exports, {len(masks)} foil masks and all linked native assets.")


def normalize_master(data, path, illustration=None):
    root = ET.fromstring(data)
    seen = set()
    def visit(el):
        attrs = dict(el.attrib)
        aid = attrs.get("id")
        if aid in ART_IDS:
            require(aid not in seen, "Duplicate illustration slot")
            seen.add(aid)
            img = el
            if el.tag == SVG + "svg":
                require(len(el) == 1 and el[0].tag == SVG + "image", "Unexpected portrait crop")
                require(set(attrs) <= {"id","x","y","width","height","viewBox","preserveAspectRatio","mask","data-horizontal-offset"}, "Unexpected crop attributes")
                numbers = [float(x) for x in attrs["viewBox"].split()]
                require(len(numbers) == 4 and numbers[2]>0 and numbers[3]>0, "Invalid crop")
                img = el[0]
            require(img.tag == SVG+"image" and not len(img), "Unexpected illustration element")
            require(set(img.attrib) <= {"id","x","y","width","height","mask","data-horizontal-offset","preserveAspectRatio","href",XLINK}, "Unexpected illustration attributes")
            href = img.get(XLINK) or img.get("href")
            require(isinstance(href, str) and ":" not in href and not href.startswith("/"), "Invalid illustration reference")
            if illustration:
                require(posixpath.normpath(posixpath.join(posixpath.dirname(path), href)) == illustration, "Master references different artwork")
            fixed = {key:attrs.get(key) for key in ("id","x","y","width","height","mask","data-horizontal-offset")}
            return ("illustration", fixed)
        for key in ("href",XLINK):
            val=attrs.get(key)
            if val and not val.startswith(("#","data:")):
                attrs[key]=posixpath.normpath(posixpath.join(posixpath.dirname(path),val))
        return (el.tag, attrs, (el.text or "").strip(), [(visit(child),(child.tail or "").strip()) for child in el])
    result=visit(root)
    require("card-illustration" in seen, "Missing main illustration")
    return result

def verify_batch(before, after, audit_path, output):
    require(all(re.fullmatch(r"[a-f0-9]{40}", c) for c in (before,after)), "Invalid Git commit")
    audit=json.loads(Path(audit_path).read_bytes())
    require(audit["sourceCommit"] == before, "Wrong audited commit")
    old_assets=audit["manifest"]["assets"]
    diff=git("diff","--no-renames","--raw","--no-abbrev","-z",before,after).split(b"\0")
    changed={}
    for i in range(0,len(diff)-1,2):
        meta=diff[i].decode().split()
        path=diff[i+1].decode()
        old_mode,new_mode,old_oid,new_oid,status=meta
        require(status in ("M","A") and new_mode=="100644" and old_mode in (":000000",":100644"), "Deletion or file-mode change")
        changed[path]=(old_oid,new_oid)
    require(ACTIVE in changed and HISTORY in changed, "No complete artwork-batch history")
    # Use the planner's reviewed paths from the same immutable target tree.
    # Regular site files still run the application suite and package byte checks.
    planner = Path(__file__).with_name("site-release.mjs")
    site_files = set(json.loads(subprocess.check_output(["node", planner, "site-paths", after])))
    changed = {path: oids for path, oids in changed.items() if path not in site_files}
    # Unrelated code, tests, libraries, rules and templates always go through the full suite.
    possible=re.compile(r"(?:public/assets/cards/(?:downloads/)?(?:baby|super-17)-[a-z0-9-]+\.webp|tools/card-corrections/v3-gt-published-art-\d{2}/native/(?:art|masters)/[a-z0-9-]+\.(?:png|svg)|tools/card-corrections/v3-gt-published-art/history/[a-f0-9]{64}\.(?:webp|js|json))")
    require(all(p in ({ACTIVE,HISTORY,CATALOG}|VARIANTS) or possible.fullmatch(p) for p in changed), "The change also includes other artwork or site inputs")
    old=decode(object_bytes(before, ACTIVE),ACTIVE)
    new=decode(object_bytes(after, ACTIVE),ACTIVE)
    require(new[:len(old)] == old and 1 <= len(new)-len(old) <= 50,"Expected 1–50 newly reviewed fronts")
    indexed(new,"id")
    added=new[len(old):]
    allowed={ACTIVE,HISTORY}
    current_entries={}
    replacements={}
    catalog_edits={}
    originals={}
    old_master_list=git("ls-tree","-r","--name-only","-z",before,"--","tools/card-templates/v3").decode().split("\0")
    old_master_by_id={}
    for p in old_master_list:
        if "/native/masters/" in p and p.endswith(".svg"):
            old_master_by_id.setdefault(posixpath.basename(p)[:-4],[]).append(p)
    for c in added:
        k=c["id"]
        require(re.fullmatch(r"(?:baby|super-17)-[a-z0-9-]+", k),"Invalid card ID")
        require(c["set"] in ("Baby Saga","Super 17 Saga"),"Unrecognized card set")
        master=c["master"];art=c["illustration"]
        require(type(c["batch"]) is int and 1<=c["batch"]<=99,"Invalid batch")
        prefix=f"tools/card-corrections/v3-gt-published-art-{c['batch']:02d}/native/"
        require(master==prefix+"masters/"+k+".svg" and master in changed and changed[master][0]=="0"*40,"Expected a new versioned master")
        candidates=old_master_by_id.get(k,[])
        require(len(candidates)==1,"Canonical native master is ambiguous")
        previous_master=candidates[0]
        if art in changed:
            require(art==prefix+"art/"+k+".png" and changed[art][0]=="0"*40, "Expected new versioned PNG")
            allowed.add(art)
        else:
            require(art.startswith(previous_master.split("/native/masters/")[0]+"/native/assets/") and ".." not in art.split("/"),"Unexpected retained illustration")
        originals[k]=(previous_master,art)
        allowed.add(master)
        exports=indexed(c["exports"],"field")
        require(exports.keys()==FIELDS.keys(),"Expected both primary WebPs")
        for field,(scale,sub) in FIELDS.items():
            e=exports[field];path=f"public/assets/cards/{sub}{k}.webp";url=path[6:]
            require(path==e["path"] and path in changed and url in old_assets, "Unknown or missing existing front")
            require(old_assets[url]["sha256"]==e["previous"],"Previous image differs from the verified release")
            allowed.add(path)
            current_entries[url]={"sha256":e["sha256"],"key":"sha256/"+e["sha256"]+".webp","size":e["bytes"]}
            replacements[url+"?v="+e["previous"][:12]]=(url+"?v="+e["sha256"][:12],k,field)
    # Download the small set of changed files in one Git negotiation on a partial checkout.
    if subprocess.run(["git","config","--bool","--get","remote.origin.promisor"],capture_output=True,text=True).stdout.strip()=="true":
        needed={oid for pair in changed.values() for oid in pair if oid!="0"*40}
        for prior,art in originals.values():
            needed.add(git("rev-parse",f"{before}:{prior}").decode().strip())
            needed.add(git("rev-parse",f"{after}:{art}").decode().strip())
        git("-c","fetch.negotiationAlgorithm=noop","fetch","--quiet","--no-write-fetch-head","--no-tags","--refmap=","--filter=blob:none","--stdin","origin",input=("\n".join(sorted(needed))+"\n").encode())
    seen=set()
    def apply_urls(row, key):
        for field in FIELDS:
            oldurl=row.get(field)
            if oldurl in replacements:
                newurl,k,expected_field=replacements[oldurl]
                require(k==key and field==expected_field,"Artwork targets another card or field")
                row[field]=newurl;seen.add(oldurl)
    for path in [CATALOG,*sorted(VARIANTS)]:
        prior=decode(object_bytes(before,path),path);current=decode(object_bytes(after,path),path)
        if path==CATALOG:
            for row in prior:apply_urls(row,row["id"])
        else:
            for row in prior["cards"]:
                for portrait in row["portraits"]:
                    key=portrait["image"].split("?")[0].rsplit("/",1)[-1].removesuffix(".webp")
                    apply_urls(portrait,key)
        require(prior==current,"Catalog identities, rules, stats or unrelated URLs changed")
        if path in changed:allowed.add(path)
    require(seen==replacements.keys(),"Missing image revision in catalog or variants")
    prior_history=indexed(decode(object_bytes(before,HISTORY),HISTORY),"path")
    new_history=indexed(decode(object_bytes(after,HISTORY),HISTORY),"path")
    expected_history=dict(prior_history)
    for p in changed:
        if p not in ({CATALOG}|VARIANTS) and not p.startswith("public/assets/cards/"):continue
        old=object_bytes(before,p);new=object_bytes(after,p);h=digest(old)
        if p in prior_history:
            entry=dict(prior_history[p]);require(entry["after_sha256"]==h,"Broken historical continuity")
        else:
            store="tools/card-corrections/v3-gt-published-art/history/"+h+posixpath.splitext(p)[1]
            require(git("rev-parse",f"{after}:{store}").decode().strip()==changed[p][0],"Incorrect historical copy")
            if store in changed:allowed.add(store)
            entry={"path":p,"before_file":store,"before_sha256":h,"before_encoding":"raw"}
        entry["after_sha256"]=digest(new);expected_history[p]=entry
    require(expected_history==new_history,"Unexpected change in historical release data")
    require(allowed==changed.keys(),"Unexpected file in the artwork release")
    for c in added:
        k=c["id"];prior,art=originals[k]
        require(digest(object_bytes(after,art))==c["nativeArtSha256"], "Editable art checksum differs")
        require(normalize_master(object_bytes(before,prior),prior)==normalize_master(object_bytes(after,c["master"]),c["master"],art),"Card frame, lettering, statistics or artwork window changed")
        for e in c["exports"]:
            inspect_images(object_bytes(before,e["path"]),object_bytes(after,e["path"]),e,FIELDS[e["field"]][0])
    Path(output).write_text(json.dumps({"count":len(added),"assets":current_entries}))

if __name__=="__main__":
    try:
        if len(sys.argv) == 3 and sys.argv[1] == "--reviewed-exports":
            from reviewed_exports import verify_reviewed_exports
            verify_reviewed_exports(Path(__file__).resolve().parents[2], sys.argv[2])
        elif len(sys.argv) >= 3 and sys.argv[1] == "--image-patch":
            options = sys.argv[3:]
            require(len(options) % 2 == 0 and all(key == "--before" for key in options[::2]), "Expected --before REVISION for each subsequent release")
            verify_image_patch(sys.argv[2], options[1::2])
        else:
            verify_batch(*sys.argv[1:])
    except (OSError,ValueError,TypeError,KeyError,IndexError,ImportError,ET.ParseError,subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr);sys.exit(1)

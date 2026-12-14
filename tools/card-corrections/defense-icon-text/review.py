"""Build lossless rules-only corrections from the pinned card catalog and native paths."""
import csv
import hashlib
import io
import json
import math
import os
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from functools import lru_cache
from pathlib import Path, PurePosixPath

import numpy as np
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from lxml import etree as ET
from PIL import Image

OUT = Path("card-text-review")
OUT.mkdir(exist_ok=True)
CACHE = Path(os.environ.get("OCG_CARD_CACHE") or tempfile.mkdtemp(prefix="ocg-card-sources-"))
CACHE.mkdir(exist_ok=True,parents=True)
S = "{http://www.w3.org/2000/svg}"
XLINK = "{http://www.w3.org/1999/xlink}href"
PIN = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
tree = {}
by_name = defaultdict(list)
for row in subprocess.check_output(["git", "ls-tree", "-r", "HEAD"], text=True).splitlines():
    obj, name = row.split("\t", 1)
    tree[name] = obj.split()[-1]
    by_name[PurePosixPath(name).name].append(name)
# A word used as the object of a sentence remains part of its effect.
LABEL = re.compile(r"(?:^|(?<=[.!?]))\s*(Endurance\s+0|Starburst)\.(?=\s|$)", re.I)
def clean(text):
    return LABEL.sub("", text).strip()
def digest(data):
    return hashlib.sha256(data).hexdigest()
def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
def bytes_at(path):
    oid = tree[path]
    local = CACHE / oid
    if local.exists():
        return local.read_bytes()
    url = "https://raw.githubusercontent.com/Kaoxt/dragonball/" + PIN + "/" + urllib.parse.quote(path)
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                data = response.read()
            assert hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() == oid
            temp = local.with_suffix("." + str(os.getpid()) + "." + str(time.monotonic_ns()))
            temp.write_bytes(data)
            temp.replace(local)
            return data
        except Exception:
            if i == 3:
                raise
            time.sleep(i + 1)
def byid(root, nodeid):
    return next(iter(root.xpath(".//*[@id=$id]", id=nodeid)), None)
def refs(card):
    paths = by_name[card["id"] + ".svg"]
    if card["set"] == "Lost Episodes Saga":
        num = str(card["number"])
        paths = paths + [p for p in by_name[(num.zfill(3) if num.isdigit() else num) + ".svg"] if "lost-episodes-" in p]
    return sorted((p for p in paths if "/masters/" in p and "/before/" not in p and "/history/" not in p and "/donors/" not in p and "/backers/" not in p), key=lambda p: ("/card-corrections/" not in p, len(p), p))
def matrix(value):
    t = Transform()
    for op, args in re.findall(r"(\w+)\(([^)]*)\)", value or ""):
        a = [float(x) for x in re.findall(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", args)]
        if op == "translate":
            t = t.translate(*a)
        elif op == "scale":
            t = t.scale(*a)
        elif op == "rotate":
            pivot=a[1:] if len(a)>1 else [0,0]
            t=t.translate(*pivot).rotate(math.radians(a[0])).translate(-pivot[0],-pivot[1])
        elif op == "matrix":
            t = t.transform(Transform(*a))
        else:
            raise ValueError("unsupported rule transform " + op)
    return t
def bounds(node, parent=Transform()):
    tr = parent.transform(matrix(node.get("transform")))
    if node.tag == S+"path":
        pen = BoundsPen(None)
        parse_path(node.get("d"), TransformPen(pen, tr))
        return pen.bounds
    boxes = [b for el in node for b in [bounds(el, tr)] if b]
    return union(boxes) if boxes else None
def union(bs):
    return min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)
def translate(node, x, y=0):
    if abs(x) + abs(y) > .0000001:
        node.set("transform", f"translate({x:.9f} {y:.9f}) " + (node.get("transform") or ""))
def lines(root):
    return [e for e in root.iter() if re.fullmatch(r"rules-line-\d+", e.get("id",""))]
def icons(root):
    return [e for e in root.iter() if re.fullmatch(r"power-icon(?:-\d+)?", e.get("id",""))]
def native_text(root):
    return " ".join(e.get("aria-label","").strip() for e in lines(root)).strip()
def select_source(card):
    for path in refs(card):
        root = ET.fromstring(bytes_at(path))
        if native_text(root) == card["rules"]:
            return root, path
    return None, None
def shift_line(root, before, line_icons, remove):
    """Measure existing outlined glyphs in their line and close only the removed word gaps."""
    label = before.get("aria-label","")
    glyphs = list(before)
    words = re.findall(r"\S+", label)
    if sum(map(len,words)) != len(glyphs):
        raise ValueError("native glyph/letter mapping needs review: " + label)
    tr = matrix(before.get("transform"))
    if tr.xx <= 0 or abs(tr.xy)+abs(tr.yx)>1e-7:
        raise ValueError("unexpected rules-line transform")
    items = []
    offset=0
    for i,word in enumerate(words):
        gs=glyphs[offset:offset+len(word)]
        offset+=len(word)
        b=union([bounds(g,tr) for g in gs])
        items.append((b,i in remove,gs,False,word))
    for ic in line_icons:
        items.append((bounds(ic),False,[ic],True,""))
    items.sort(key=lambda q:q[0][0])
    all_box=union([q[0] for q in items])
    kept=[q for q in items if not q[1]]
    if not kept:
        before.getparent().remove(before)
        return False
    if not remove:
        return True
    last=None
    removed=False
    shifts={}
    cumulative=0
    for box,discard,els,is_icon,word in items:
        if discard:
            for el in els:
                before.remove(el)
            removed=True
            continue
        replacement=is_icon and els[0].get("data-ocg-defense-marker")=="true"
        if last is not None and (removed or replacement or last[3]):
            gap=(12 if last[2] or is_icon else 9.8) * tr.xx
            cumulative=last[0][2]+last[1]+gap-box[0]
        shifts[id(els[0])]=cumulative
        last=(box,cumulative,is_icon,replacement)
        removed=False
    left=min(q[0][0]+shifts[id(q[2][0])] for q in kept)
    right=max(q[0][2]+shifts[id(q[2][0])] for q in kept)
    centre=(all_box[0]+all_box[2]-left-right)/2
    for _,_,els,is_icon,_ in kept:
        delta=centre+shifts[id(els[0])]
        for el in els:
            translate(el,delta if is_icon else delta/tr.xx)
    before.set("aria-label"," ".join(w for i,w in enumerate(words) if i not in remove))
    return True
def correct(root):
    old=native_text(root)
    line_list=lines(root)
    word_spans=list(re.finditer(r"\S+",old))
    removed={i for i,m in enumerate(word_spans) if any(a.start(1)<=m.start()<a.end() for a in LABEL.finditer(old))}
    line_icons=defaultdict(list)
    for ic in icons(root):
        b=bounds(ic)
        def distance(l):
            v=bounds(l)
            return abs((b[1]+b[3]-v[1]-v[3])/2)
        near=min(line_list,key=distance)
        if distance(near)>38:
            raise ValueError("could not associate icon with rules line")
        line_icons[near.get("id")].append(ic)
    pos=0
    gap=0
    for i,line in enumerate(line_list):
        words=line.get("aria-label","").split()
        rel={j for j in range(len(words)) if j+pos in removed}
        pos+=len(words)
        if not rel and not gap:
            continue
        attached=line_icons[line.get("id")]
        if shift_line(root,line,attached,rel):
            translate(line,0,-gap)
            for ic in attached:
                translate(ic,0,-gap)
        elif i+1<len(line_list):
            gap+=59
    for el in root.iter():
        if el.get("aria-label")==old:
            el.set("aria-label",clean(old))
        if el.tag==S+"desc" and el.text and old in el.text:
            el.text=el.text.replace(old,clean(old))
    assert native_text(root)==clean(old),(native_text(root),clean(old))
def getpaper(root,source):
    el=byid(root,"shared-rules-component")
    if el is None:
        raise ValueError("card has a different rules panel")
    paper=deepcopy(el)
    for im in paper.iter(S+"image"):
        href=im.get(XLINK) or im.get("href")
        rel=os.path.normpath(str(PurePosixPath(source).parent/href))
        if rel not in tree:
            options=by_name[PurePosixPath(href).name]
            if not options:
                # Some archived standalone SVGs retained a prefixed content hash.
                suffix=PurePosixPath(href).name.split("-")[-1]
                options=by_name[suffix]
            if not options:
                raise ValueError("missing native panel texture: "+href)
            rel=options[0]
        bytes_at(rel)
        im.set(XLINK,(CACHE/tree[rel]).as_uri())
    return paper
def fragment(root,source,mode,scale):
    width=int(float(root.get("width")));height=int(float(root.get("height")))
    assert width==1060 and height==1484
    top=970
    box_height=365
    svg=ET.Element(S+"svg",nsmap={None:S[1:-1],"xlink":XLINK[1:].split("}")[0]},width=str(width),height=str(box_height),viewBox=f"0 {top} {width} {box_height}")
    if mode=="paper":
        clip=byid(root,"paper-power-panel-clip")
        if clip is not None:
            defs=ET.SubElement(svg,S+"defs")
            defs.append(deepcopy(clip))
        svg.append(getpaper(root,source))
    else:
        for el in lines(root)+icons(root):
            svg.append(deepcopy(el))
    return svg
def render(svg,scale):
    command=["inkscape","--pipe","--export-type=png","--export-width="+str(1060*scale),"--export-filename=-"]
    p=subprocess.run(command,input=ET.tostring(svg),capture_output=True,check=True)
    return Image.open(io.BytesIO(p.stdout)).convert("RGBA")
def over(paper,ink):
    return np.asarray(Image.alpha_composite(paper,ink).convert("RGB")).astype(np.int16)
def image_path(card,k):
    return "public"+card[k].split("?")[0]
def edit_image(card,k,root,new,source,renders):
    path=image_path(card,k)
    raw=bytes_at(path)
    original=Image.open(io.BytesIO(raw)).convert("RGB")
    w,h=original.size
    scale=w//1060
    assert w==1060*scale and h==1484*scale and scale in [1,2],original.size
    if scale not in renders:
        oldink=render(fragment(root,source,"ink",scale),scale)
        newink=render(fragment(new,source,"ink",scale),scale)
        paper=render(fragment(root,source,"paper",scale),scale)
        renders[scale]=(oldink,newink,over(paper,oldink),over(paper,newink),np.asarray(paper.convert("RGB")).astype(np.int16))
    oldink,newink,oldcomp,newcomp,paper=renders[scale]
    box=(0,970*scale,w,1335*scale)
    before=np.asarray(original.crop(box)).astype(np.int16)
    delta=np.any(np.asarray(oldink)!=np.asarray(newink),axis=2)
    assert delta.any()
    # Verify registration against the actual released card at this resolution and finish.
    # Deep-black interiors must agree, and the native paper must match around the lettering.
    deep=np.asarray(oldink)[:,:,3]>245
    if deep.sum()<50 or np.mean(np.max(np.abs(before[deep]-oldcomp[deep]),axis=1)>14)>.008:
        raise ValueError("released glyphs differ from the selected native source")
    surround=(np.asarray(oldink)[:,:,3]==0) & (np.asarray(newink)[:,:,3]==0)
    # Keep the top and side rails out of this background test.
    surround[:25*scale]=False
    surround[320*scale:]=False
    surround[:,:65*scale]=False
    surround[:,995*scale:]=False
    if np.mean(np.max(np.abs(before[surround]-paper[surround]),axis=1)>5)>.012:
        raise ValueError("released rules paper differs from the native paper")
    newpixels=before.copy()
    # Only rasterized glyph differences are allowed to write into an existing export.
    newpixels[delta]=newcomp[delta]
    result=original.copy()
    result.paste(Image.fromarray(newpixels.astype(np.uint8)),(0,box[1]))
    target=OUT/path
    target.parent.mkdir(parents=True,exist_ok=True)
    result.save(target,format="WEBP",lossless=True,method=2,exact=True)
    with Image.open(target) as decoded:
        pixels=np.asarray(decoded.convert("RGB"))
        assert np.array_equal(pixels,np.asarray(result))
        a=np.asarray(original)
        assert np.array_equal(pixels[:box[1]],a[:box[1]]) and np.array_equal(pixels[box[3]:],a[box[3]:])
        assert np.array_equal(pixels[box[1]:box[3]][~delta],a[box[1]:box[3]][~delta])
    changed=np.any(before!=newpixels,axis=2)
    patch=np.zeros((*changed.shape,4),dtype=np.uint8)
    patch[changed,:3]=newpixels[changed].astype(np.uint8)
    patch[changed,3]=255
    patchfile=OUT/"patches"/(path.removeprefix("public/assets/cards/")+".png")
    patchfile.parent.mkdir(parents=True,exist_ok=True)
    Image.fromarray(patch).save(patchfile,optimize=True)
    decoded_sha=digest(result.tobytes())
    mask=OUT/"masks"/(path.removeprefix("public/assets/cards/")+".png")
    mask.parent.mkdir(parents=True,exist_ok=True)
    Image.fromarray(delta).save(mask)
    return {"path":path,"patch":str(patchfile.relative_to(OUT)),"decoded_rgb_sha256":decoded_sha,"before_sha256":digest(raw),"after_sha256":digest(target.read_bytes()),"size":target.stat().st_size,"dimensions":[w,h],"mask_origin":[0,box[1]],"mask":str(mask.relative_to(OUT)),"outside_mask_changed":0,"changed_pixels":int(np.any(before!=newpixels,axis=2).sum())}

def defense_marker(root):
    """Keep the printed defensive timing visible when the old word was its only indicator."""
    if not re.search(r"(?:^|(?<=[.!?]))\s*Starburst\.",native_text(root),re.I):
        return
    if any(el.get("aria-label")=="Stop attack" for el in icons(root)):
        return
    line=next(l for l in lines(root) if "Starburst." in l.get("aria-label",""))
    n=len("".join(line.get("aria-label").split("Starburst.",1)[0].split()))
    letters=list(line)[n:n+9]
    box=union([bounds(g,matrix(line.get("transform"))) for g in letters])
    h=34.3*matrix(line.get("transform")).yy
    donor=ET.fromstring(bytes_at(next(p for p in by_name["shadow-dragon-050-orange-eagle-dodge.svg"] if p.startswith("tools/card-templates/"))))
    symbol=deepcopy(byid(donor,"power-icon"))
    symbol.set("id","power-icon-2" if icons(root) else "power-icon")
    symbol.set("data-ocg-defense-marker","true")
    symbol.set("transform",f"translate({box[0]} {box[1]}) scale({h/38})")
    if any(el.get("aria-label")=="Constant power" for el in icons(root)):
        # Mai's original has a passive modifier and a separately usable once-per-Combat defense.
        defense=next(l for l in lines(root) if l.get("aria-label","").startswith("Once per Combat, stop any attack."))
        old_bounds=bounds(defense)
        scale=matrix(defense.get("transform")).yy
        symbol.set("transform",f"translate(0 {old_bounds[1]}) scale({34.3*scale/38})")
        shield=bounds(symbol)
        gap=12*scale
        width=shield[2]-shield[0]
        translate(defense,(width+gap)/2)
        translate(symbol,old_bounds[0]-(width+gap)/2-shield[0])
        defense.addnext(symbol)
    else:
        line.addnext(symbol)
def direct_source(card):
    if card["id"]=="fusion-024-tien-s-surprise-technique":
        f=Path(__file__).with_name("fusion-024-native-rules.svg")
        if f.is_file():
            root=ET.parse(str(f)).getroot()
            if native_text(root)==card["rules"]:
                return root,str(f)
    return select_source(card)
def process(card):
    source=None
    existing=[]
    try:
        root,source=direct_source(card)
        if root is None:
            raise ValueError("no archived native text matching the published wording")
        backer=(card.get("gtBacker") or {}).get("native",{}).get("power",{})
        revised_backer=None
        if backer.get("text","").startswith("Starburst. "):
            from backer_power import remove_marker
            line=next(l for l in lines(root) if "Starburst." in l.get("aria-label",""))
            pos=len("".join(line.get("aria-label").split("Starburst.",1)[0].split()))
            glyphs=[bounds(el) for el in list(line)[pos:pos+len("Starburst.")]]
            revised_backer=remove_marker(backer,glyphs)
        new=deepcopy(root)
        defense_marker(new)
        correct(new)
        renders={}
        for k in ("image","downloadImage","foilImage","foilDownloadImage"):
            if k in card:
                existing.append(edit_image(card,k,root,new,source,renders))
        # Retain portable outlined type with its natural native coordinate system.
        overlay=ET.Element(S+"svg",nsmap={None:S[1:-1]},width="1060",height="1484",viewBox="0 0 1060 1484")
        for el in lines(new)+icons(new):
            overlay.append(deepcopy(el))
        d=OUT/"native"/(card["id"]+".svg")
        d.parent.mkdir(exist_ok=True)
        d.write_bytes(ET.tostring(overlay,encoding="utf-8",xml_declaration=True))
        if revised_backer:
            write_json(OUT/"backers"/(card["id"]+".json"),revised_backer)
        return {"status":"verified","source":source,"exports":existing}
    except Exception as e:
        for k in ("image","downloadImage","foilImage","foilDownloadImage"):
            if k in card:
                target=OUT/image_path(card,k)
                target.unlink(missing_ok=True)
        return {"status":"held","source":source,"reason":str(e)}
def main():
    src=Path("public/cards/catalog.js").read_text()
    catalog=json.loads(src[src.index("["):src.rindex("]")+1])
    affected=[c for c in catalog if LABEL.search(c.get("rules",""))]
    # Put the two reference cards near the top of the job log.
    affected.sort(key=lambda c:c["id"]!="shadow-dragon-050-orange-eagle-dodge")
    audit={"pin":PIN,"catalog_cards":len(catalog),"sets":dict(Counter(c["set"] for c in catalog)),"cards":{}}
    def record(pair):
        c,r=pair
        old=c["rules"]
        entry={"set":c["set"],"number":c["number"],"name":c["name"],"rules_before":old,"rules_after":clean(old),"display_labels":[m.group(1) for m in LABEL.finditer(old)],**r}
        backer=c.get("gtBacker",{})
        if backer:
            power=backer.get("power") or {}
            if isinstance(power,dict) and LABEL.search(power.get("rules","")):
                entry["backer_rules_before"]=power["rules"]
                entry["backer_rules_after"]=clean(power["rules"])
        audit["cards"][c["id"]]=entry
        print(r["status"],c["id"],r.get("reason",""),flush=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        for c,r in zip(affected,pool.map(process,affected)):
            record((c,r))
    audit["protected_references"]=[{"id":c["id"],"set":c["set"],"number":c["number"],"name":c["name"],"wording":clean(c["rules"])} for c in catalog if re.search(r"\bstar[ -]?bursts?\b|\bendurance\s+0\b",clean(c.get("rules","")),re.I)]
    supplemental=json.loads(Path(__file__).with_name("supplemental-sources.json").read_text())
    missing_rules={c["id"] for c in catalog if not c.get("rules")}
    assert set(supplemental)==missing_rules
    def inspect_source(kv):
        key,path=kv
        text=native_text(ET.fromstring(bytes_at(path)))
        if LABEL.search(text):
            raise ValueError("Unresolved rendered label on "+key+": "+path)
        return key,path
    with ThreadPoolExecutor(max_workers=5) as workers:
        supplemental=dict(workers.map(inspect_source,supplemental.items()))
    audit["additional_native_sources"]=supplemental
    write_json(OUT/"review.json",audit)
    (OUT/"apply_review.py").write_bytes(Path(__file__).with_name("apply_review.py").read_bytes())
    with (OUT/"card-list.csv").open("w",newline="") as f:
        w=csv.writer(f)
        w.writerow(["Set","Number","Card","Removed display labels","Previous rules","Revised rules","Status","Verification notes"])
        for rec in audit["cards"].values():
            w.writerow([rec["set"],rec["number"],rec["name"]," / ".join(rec["display_labels"]),rec["rules_before"],rec["rules_after"],rec["status"],rec.get("reason","All exports checked")])
    print("RESULTS",Counter(r["status"] for r in audit["cards"].values()),"of",len(affected),"in",len(catalog),"catalog entries",flush=True)
if __name__=="__main__":
    main()

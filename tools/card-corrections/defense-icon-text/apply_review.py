"""Apply a verified card-text release to a staging checkout without overwriting newer edits.

Usage: python apply_review.py /path/to/repo /path/to/staged-output
The staging directory must be separate from the source checkout. Requires Pillow.
"""
import hashlib
import json
import os
import shutil
import sys
from pathlib import Path
from PIL import Image

HERE=Path(__file__).resolve().parent
source=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
if out==source or out in source.parents:
    raise SystemExit("Choose a separate staging directory for the reviewed changes.")
audit=json.loads((HERE/"review.json").read_text())
assert all(c["status"]=="verified" for c in audit["cards"].values()),"Held cards require a reviewed release."
catalog_path=Path("public/cards/catalog.js")
text=(source/catalog_path).read_text()
decoder=json.JSONDecoder()
start=text.index("[")+1
end=text.rindex("]")
cursor=start
changed=[]
seen=set()
def sha(data):
    return hashlib.sha256(data).hexdigest()
while cursor<end:
    while cursor<end and text[cursor] in " ,\n\r\t":
        cursor+=1
    if cursor==end:break
    card,stop=decoder.raw_decode(text,cursor)
    original=card["id"]
    record=audit["cards"].get(original)
    if record:
        assert original not in seen
        seen.add(original)
        assert card["rules"]==record["rules_before"],"The current wording has changed: "+original
        card["rules"]=record["rules_after"]
        if any(v.lower()=="endurance 0" for v in record["display_labels"]):
            # Preserve the numeric property for gameplay, including the Tien trigger.
            assert card.get("endurance",0)==0,original
            card["endurance"]=0
        if "backer_rules_after" in record:
            back=card["gtBacker"]
            assert back["power"]["rules"]==record["backer_rules_before"]
            assert back["native"]["power"]["text"]==record["backer_rules_before"]
            native=json.loads((HERE/"backers"/(original+".json")).read_text())
            assert native["text"]==record["backer_rules_after"]
            back["power"]["rules"]=native["text"]
            back["native"]["power"]=native
            back["revision"]=sha(json.dumps(back["native"],sort_keys=True,ensure_ascii=False).encode())[:16]
        for export in record["exports"]:
            path=Path(export["path"])
            old=source/path
            assert sha(old.read_bytes())==export["before_sha256"],"The current artwork has changed: "+str(path)
            fields=[k for k in ("image","downloadImage","foilImage","foilDownloadImage") if k in card and "public"+card[k].split("?")[0]==str(path)]
            assert len(fields)==1,fields
            dest=out/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            # Complete packages include final lossless files. Compact packages restore the same pixels from exact native deltas.
            full=HERE/path
            if full.exists():
                content=full.read_bytes()
                assert sha(content)==export["after_sha256"]
                if dest.exists():
                    assert sha(dest.read_bytes())==export["after_sha256"]
                else:
                    try:
                        os.link(full,dest)
                    except OSError:
                        shutil.copyfile(full,dest)
            else:
                with Image.open(old) as old_image:
                    im=old_image.convert("RGB")
                with Image.open(HERE/export["patch"]) as delta:
                    assert delta.mode=="RGBA"
                    alpha=delta.getchannel("A")
                    assert set(alpha.getdata())<={0,255}
                    im.paste(delta.convert("RGB"),tuple(export["mask_origin"]),alpha)
                assert sha(im.tobytes())==export["decoded_rgb_sha256"]
                im.save(dest,format="WEBP",lossless=True,method=2,exact=True)
            with Image.open(dest) as check:
                assert sha(check.convert("RGB").tobytes())==export["decoded_rgb_sha256"]
            field=fields[0]
            card[field]=card[field].split("?")[0]+"?v="+sha(dest.read_bytes())[:12]
        content=json.dumps(card,ensure_ascii=False,separators=(",",":"))
        changed.append((cursor,stop,content))
    cursor=stop
assert seen==set(audit["cards"]),set(audit["cards"])-seen
parts=[];pos=0
for a,b,value in changed:
    parts.extend([text[pos:a],value]);pos=b
parts.append(text[pos:])
dest=out/catalog_path
dest.parent.mkdir(parents=True,exist_ok=True)
dest.write_text("".join(parts))
print(f"Staged {len(changed)} card records and all of their verified lossless exports in {out}.")

#!/usr/bin/env python3
"""Reproduce the approved size-only edit; preserve every other native source byte.

Run: python update_native.py ORIGINAL.svg OUTPUT.svg
Retain the input master's relative asset directory beside the output.
"""
from pathlib import Path
from hashlib import sha256
import argparse,json,re

TRANSFORM='translate(211.75 1409.5) scale(0.85) translate(-211.75 -1409.5)'

def change(raw,row):
    digest=lambda b:sha256(b).hexdigest()
    if digest(raw)==row['native_after_sha256']:return raw
    assert digest(raw)==row['native_before_sha256'],'Unexpected source revision'
    m=re.search(rb'<(?:[\w.-]+:)?g\b[^>]*\bid="saga-emblem"[^>]*>',raw)
    assert m and b'transform=' not in m.group()
    opening=raw[m.start():m.end()-1]+b' transform="'+TRANSFORM.encode()+b'" data-approved-scale="0.85">'
    output=raw[:m.start()]+opening+raw[m.end():]
    assert digest(output)==row['native_after_sha256']
    return output

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('destination',type=Path);args=p.parse_args()
    release=json.loads((Path(__file__).parent/'release.json').read_text())
    row=next(c for c in release['cards'] if c['id']==args.source.stem)
    output=change(args.source.read_bytes(),row)
    assert change(output,row)==output
    args.destination.parent.mkdir(parents=True,exist_ok=True)
    args.destination.write_bytes(output)

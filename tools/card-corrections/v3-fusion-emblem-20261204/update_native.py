#!/usr/bin/env python3
"""Update a recovered production SVG using the approved exact native group.

Usage: python update_native.py ORIGINAL.svg OUTPUT.svg
Linked ../assets files must accompany the output master, unchanged.
"""
from pathlib import Path
from hashlib import sha256
import argparse,json,re
from lxml import etree as E

def span(data):
    start=re.search(rb'<(?:[\w.-]+:)?g\b[^>]*\bid=[\"\x27]saga-emblem[\"\x27][^>]*>',data)
    assert start,'Missing native emblem group'
    depth=1
    for token in re.finditer(rb'</?(?:[\w.-]+:)?g\b[^>]*>',data[start.end():]):
        tag=token.group()
        if tag.startswith(b'</'):depth-=1
        elif not tag.endswith(b'/>'):depth+=1
        if depth==0:return start.start(),start.end()+token.end()
    raise ValueError('Unclosed emblem group')

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('source',type=Path);parser.add_argument('destination',type=Path);args=parser.parse_args()
    here=Path(__file__).resolve().parent
    release=json.loads((here/'release.json').read_text())
    row=next(c for c in release['cards'] if c['id']==args.source.stem)
    raw=args.source.read_bytes();hash=lambda value:sha256(value).hexdigest()
    if hash(raw)==row['native_after_sha256']:
        output=raw
    else:
        assert hash(raw)==row['native_before_sha256'],'Unexpected native source revision'
        logo=E.parse(str(here/'approved-footer.svg')).getroot()
        logo.set('transform',row['native_group_transform'])
        a,b=span(raw)
        assert hash(raw[:a]+raw[b:])==row['native_unchanged_bytes_sha256']
        output=raw[:a]+E.tostring(logo,encoding='UTF-8')+raw[b:]
        assert hash(output)==row['native_after_sha256']
    args.destination.parent.mkdir(parents=True,exist_ok=True)
    args.destination.write_bytes(output)

#!/usr/bin/env python3
"""Apply exact approved Kid Buu footer crops and independently verify protected pixels.

Default: verification only. --apply accepts only the pinned original or final
SHA-256 for each image and atomically writes the exact reviewed lossless export.
Pillow 13.0.0 / libwebp 1.6.0 is required to reproduce the delivery bytes.
"""
from pathlib import Path
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
import argparse, gzip, io, json
from PIL import Image, ImageChops

ROOT=Path(__file__).resolve().parents[3]
HERE=Path(__file__).resolve().parent
digest=lambda value:sha256(value).hexdigest()

def verify(row,apply=False):
    target=ROOT/row['path'];content=target.read_bytes();current=digest(content)
    assert current in (row['before_sha256'],row['after_sha256']),('Unexpected file',row['path'])
    image=Image.open(io.BytesIO(content)).convert('RGB')
    assert image.size==(row['width'],row['height'])
    crops={}
    for key in ('before_crop','after_crop','mask'):
        data=(ROOT/row[key]).read_bytes()
        assert digest(data)==row[key+'_sha256'],row[key]
        crops[key]=Image.open(io.BytesIO(data)).copy()
    box=tuple(row['crop_bbox'])
    before_crop=crops['before_crop'].convert('RGB')
    after_crop=crops['after_crop'].convert('RGB')
    mask=crops['mask'].convert('L')
    outside=ImageChops.difference(before_crop,after_crop)
    outside.paste((0,0,0),(0,0),mask)
    assert outside.getbbox() is None,'Crop changes outside the native logo mask'
    if current==row['before_sha256']:
        assert apply,('Image has not received the approved smaller logo',row['path'])
        assert digest(image.tobytes())==row['before_rgb_sha256']
        assert ImageChops.difference(image.crop(box),before_crop).getbbox() is None
        image.paste(after_crop,box)
        assert digest(image.tobytes())==row['after_rgb_sha256']
        encoded=io.BytesIO();image.save(encoded,'WEBP',lossless=True,method=4)
        output=encoded.getvalue()
        assert digest(output)==row['after_sha256'],('Encoder does not reproduce reviewed bytes',row['path'])
        assert digest(Image.open(io.BytesIO(output)).convert('RGB').tobytes())==row['after_rgb_sha256']
        temp=target.with_suffix('.verified.tmp');temp.write_bytes(output);temp.replace(target)
    assert digest(image.tobytes())==row['after_rgb_sha256']
    assert ImageChops.difference(image.crop(box),after_crop).getbbox() is None
    # Reconstruct the original entire image from only its tiny retained footer.
    original=image.copy();original.paste(before_crop,box)
    assert digest(original.tobytes())==row['before_rgb_sha256'],'Unrelated pixels changed'
    protected=image.copy();protected.paste((0,0,0),(box[0],box[1]),mask)
    assert digest(protected.tobytes())==row['protected_rgb_sha256']
    return row['path']

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--apply',action='store_true');args=parser.parse_args()
    if args.apply:
        packed=gzip.decompress((HERE/'reviewed-release.json.gz').read_bytes())
        assert digest(packed)==(HERE/'reviewed-release.sha256').read_text().strip()
        if (HERE/'release.json').exists():assert (HERE/'release.json').read_bytes()==packed
        else:(HERE/'release.json').write_bytes(packed)
    release=json.loads((HERE/'release.json').read_text())
    outputs=[e for c in release['cards'] for e in c['exports']]
    assert len(release['cards'])==141 and len(outputs)==282
    with ThreadPoolExecutor(max_workers=4) as pool:
        for count,_ in enumerate(pool.map(lambda row:verify(row,args.apply),outputs),1):
            if count%30==0:print(f'Verified {count}/282 exact exports; unrelated pixels unchanged',flush=True)
    if args.apply:
        revisions=json.loads((HERE/'integration-files.json').read_text())
        revision=next(row for row in revisions if row['path']=='public/cards/catalog.js')
        path=ROOT/revision['path'];raw=path.read_bytes();current=digest(raw)
        assert current in (revision['before_sha256'],revision['after_sha256'])
        if current==revision['before_sha256']:
            text=raw.decode('utf-8')
            for row in outputs:
                url='/'+row['path'][7:]+'?v='
                old=url+row['before_sha256'][:12];new=url+row['after_sha256'][:12]
                assert text.count(old)==1,old
                text=text.replace(old,new)
            updated=text.encode('utf-8')
            assert digest(updated)==revision['after_sha256']
            path.write_bytes(updated)

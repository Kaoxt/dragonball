"""Render the paired card fronts and preserve the exact clean pixels needed by GT backers."""
import argparse
import hashlib
import io
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from lxml import etree as ET
from PIL import Image,ImageChops

NATIVE=Path(__file__).resolve().parent
ROOT=NATIVE.parent

def raster(path,width):
    ev={**os.environ,'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1'}
    result=subprocess.run(['inkscape',str(path),'--export-type=png',f'--export-width={width}','--export-filename=-'],capture_output=True,env=ev,check=True)
    with Image.open(io.BytesIO(result.stdout)) as im:
        assert im.size==(width,width*7//5)
        if 'A' in im.getbands():assert im.getchannel('A').getextrema()==(255,255)
        return im.convert('RGB')

def encoded(im,dest):
    dest.parent.mkdir(parents=True,exist_ok=True)
    temp=dest.with_suffix('.partial');im.save(temp,format='WEBP',lossless=True,method=3,exact=True)
    with Image.open(temp) as restored:
        assert restored.size==im.size and ImageChops.difference(restored.convert('RGB'),im).getbbox() is None
    temp.replace(dest)
    return {'path':str(dest.relative_to(ROOT)),'width':im.width,'height':im.height,'size_bytes':dest.stat().st_size,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'decoded_rgb_sha256':hashlib.sha256(im.tobytes()).hexdigest(),'lossless':True}

def render_job(card):
    n=card['number'];svg=ROOT/card['svg'];index={};clean=None
    try:
        if card['is_hi_tech']:
            tree=ET.parse(str(svg));g,=tree.xpath('//*[@id="selected-backer"]');g.getparent().remove(g)
            with tempfile.NamedTemporaryFile(dir=svg.parent,suffix='.svg',delete=False) as tmp:
                clean=Path(tmp.name);tree.write(tmp,encoding='utf-8',xml_declaration=True)
        for kind,width in [('image',1060),('download',2120)]:
            im=raster(svg,width); report=encoded(im,ROOT/card[kind]);report['site_patches']=[]
            if clean:
                base=raster(clean,width);ratio=width//1060
                zones={'stages':(810,145,1047,399)}
                if card['gtHiTech']['inherit']['pur']:zones['pur']=(42,858,180,960)
                check=im.copy()
                for k,coords in zones.items():
                    box=tuple(v*ratio for v in coords);crop=base.crop(box);p=ROOT/'site/base-patches'/f'{n}-{width}-{k}.png';p.parent.mkdir(parents=True,exist_ok=True);crop.save(p,compress_level=8);check.paste(crop,box[:2]);report['site_patches'].append({'path':str(p.relative_to(ROOT)),'xy':list(box[:2])})
                assert ImageChops.difference(check,base).getbbox() is None,(n,width,'unexpected difference outside backer fields')
                assert ImageChops.difference(im,base).getbbox() is not None
                report['site_rgb_sha256']=hashlib.sha256(base.tobytes()).hexdigest()
            else:report['site_rgb_sha256']=report['decoded_rgb_sha256']
            index[kind]=report
        proof={'number':n,'svg_sha256':hashlib.sha256(svg.read_bytes()).hexdigest(),'art_sha256':hashlib.sha256((ROOT/card['artwork_path']).read_bytes()).hexdigest(),'exports':index}
        (ROOT/'audit'/f'{n}.json').write_text(json.dumps(proof,indent=2)+'\n');return n
    finally:
        if clean:clean.unlink(missing_ok=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('numbers',nargs='*',type=int);p.add_argument('--workers',type=int,default=3);args=p.parse_args();cards=json.loads((ROOT/'cards.json').read_text());cards=[c for c in cards if not args.numbers or c['number'] in args.numbers]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures={pool.submit(render_job,c):c for c in cards};errors=[]
        for f in as_completed(futures):
            n=futures[f]['number']
            try: print('Rendered',f.result(),flush=True)
            except Exception as e:
                errors.append(n);print('Failed',n,repr(e),str(e.__cause__),file=sys.stderr,flush=True)
        if errors:raise SystemExit(f'Failed {errors}')

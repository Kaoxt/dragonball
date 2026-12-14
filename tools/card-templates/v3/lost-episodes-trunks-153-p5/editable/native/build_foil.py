"""Render a full-resolution, zero-tilt snapshot of the website's brushed Ultra Rare finish."""
from functools import lru_cache
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import subprocess
import numpy as np
from PIL import Image, ImageChops
from scipy.ndimage import uniform_filter

NATIVE = Path(__file__).resolve().parent
ROOT = NATIVE.parent
MATERIAL = NATIVE / 'foil'

def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)

@lru_cache(maxsize=2)
def materials(width, height):
    png = subprocess.run(['inkscape', str(MATERIAL / 'generic-v3.svg'), '--export-type=png',
                          f'--export-width={width}', '--export-filename=-'], capture_output=True, check=True).stdout
    with Image.open(BytesIO(png)) as image:
        assert image.size == (width, height)
        mask = np.asarray(image.convert('RGBA').getchannel('A'))
    with Image.open(MATERIAL / 'brushed-foil.webp') as texture:
        grain = np.asarray(texture.convert('RGB').getchannel('R').resize((width, height), Image.Resampling.BILINEAR))
    return mask, grain

def energy_map(image, personality):
    sample = np.asarray(image.resize((530,742), Image.Resampling.BILINEAR), dtype=np.float32)
    r, g, b = sample.transpose(2,0,1)
    raw = smooth(12,85,np.minimum(r,g)-b)*smooth(125,215,r)*(1-smooth(70,135,np.abs(r-g)))
    art_right = 406 if personality else 522
    raw[:74] = 0; raw[425:] = 0; raw[:,:8] = 0; raw[:,art_right:] = 0
    energy = uniform_filter(raw, size=5, mode='constant')
    return np.asarray(Image.fromarray(energy).resize(image.size,Image.Resampling.BILINEAR))

def master(image, personality):
    width, height = image.size
    mask, grain = materials(width, height)
    source = np.asarray(image)
    result = np.empty_like(source)
    energy = energy_map(image,personality)
    u = np.arange(width,dtype=np.float32)[None,:] / width
    right = (406 if personality else 522) / 530
    for row in range(0,height,160):
        rows = slice(row,min(row+160,height))
        v = np.arange(rows.start,rows.stop,dtype=np.float32)[:,None] / height
        rgb = source[rows].astype(np.float32)
        r,g,b = rgb.transpose(2,0,1)
        art = (u >= 8/530) & (u < right) & (v >= 74/742) & (v < 425/742)
        saturation = np.where(art, np.float32(1.22), np.float32(1.12))
        luma = r*.2126 + g*.7152 + b*.0722
        base = np.clip(((luma[:,:,None]+(rgb-luma[:,:,None])*saturation[:,:,None]-128)*1.06+128)*1.02,0,255)
        minimum = np.minimum(np.minimum(r,g),b)
        maximum = np.maximum(np.maximum(r,g),b)
        white = np.where(art,0,smooth(150,225,minimum)*(1-smooth(15,55,maximum-minimum)))
        alpha = (np.rint(255*(1-white))/255) * (mask[rows].astype(np.float32)/255)
        brush = (grain[rows].astype(np.float32)/255-.4)*1.8
        field = (u-.46)*1.5+.22*np.sin(v*7+u*3)+((v-.4)*.65+.13*np.sin(u*8-v*2))*.55
        coord = field+brush*.04
        key = 1/(1+((coord-.12)/.28)**4)
        rim = 1/(1+((coord+.75)/.13)**4)
        e = energy[rows]
        shade = .54+key*(.67+e*.14)+rim*.16+brush*(.045+key*.15+rim*.08)
        catch = (key**4*.23+rim*.085)*(1+brush*.7)
        lights = np.stack((195+e*60,207+e*35,221-e*49),axis=2)
        ink = np.rint(np.clip(base*shade[:,:,None]+lights*catch[:,:,None],0,255))
        result[rows] = np.rint(rgb+(ink-rgb)*alpha[:,:,None]).clip(0,255).astype(np.uint8)
    changed = np.any(result!=source,axis=2)
    assert not np.any(changed[mask==0]) and np.count_nonzero(changed) > width*height*.40
    return Image.fromarray(result),int(changed.sum()),int(np.count_nonzero(mask==0))

def finish_card(c):
    pair={}
    for key in ('image','download'):
        path=ROOT/c['finishes']['foil'][key];path.parent.mkdir(exist_ok=True,parents=True)
        with Image.open(ROOT/c[key]) as inp:
            regular=inp.convert('RGB')
            foil,changed,protected=master(regular,c['category'] in ('HERO','VILLAIN'))
            tmp=path.with_suffix('.tmp');foil.save(tmp,format='WEBP',lossless=True,method=4)
            with Image.open(tmp)as encoded:assert ImageChops.difference(encoded.convert('RGB'),foil).getbbox() is None
            tmp.replace(path)
            pair[key]={'path':str(path.relative_to(ROOT)),'size':list(foil.size),'sha256':sha256(path.read_bytes()).hexdigest(),'decoded_rgb_sha256':sha256(foil.tobytes()).hexdigest(),'protected_pixels_unchanged':protected,'changed_pixels':changed}
    print('Foil verified',c['number'],flush=True)
    return {'number':c['number'],'exports':pair}

def main():
    cards=json.loads((ROOT/'cards.json').read_text())
    with ProcessPoolExecutor(max_workers=3) as pool:
        entries=list(pool.map(finish_card,[c for c in cards if 'finishes' in c]))
    assert [int(c['number']) for c in entries]==[153]
    (ROOT/'foil').mkdir(exist_ok=True)
    (ROOT/'foil'/'finish-audit.json').write_text(json.dumps({'material':'Dragon Ball OCG brushed Ultra Rare','lighting_position':[0,0],'mask':'native/foil/generic-v3.svg','grain':'native/foil/brushed-foil.webp','cards':entries},indent=2)+'\n')

if __name__=='__main__':main()

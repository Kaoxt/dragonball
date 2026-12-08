"""Render revised artwork with the existing V3 frame and the set's brushed foil."""
from __future__ import annotations
import hashlib, importlib.util, io, os, subprocess
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops

def sha(data):
    return hashlib.sha256(data).hexdigest()

def normalized_art(data):
    from PIL import ImageOps
    with Image.open(io.BytesIO(data)) as source:
        return ImageOps.fit(source.convert('RGB'), (2066, 1412), method=Image.Resampling.LANCZOS)

def write_png(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, 'PNG', compress_level=4)

def lossless(image):
    buf=io.BytesIO()
    image.save(buf,'WEBP',lossless=True,exact=True,quality=80,method=3)
    b=buf.getvalue()
    if ImageChops.difference(image,Image.open(io.BytesIO(b)).convert('RGB')).getbbox():
        raise ValueError('Lossless encoding changed pixels')
    return b

def native_render(svg, width):
    env={**os.environ,'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1','MKL_NUM_THREADS':'1'}
    p=subprocess.run(['inkscape',str(svg),'--export-type=png','--export-width='+str(width),'--export-filename=-'],env=env,capture_output=True,check=True)
    with Image.open(io.BytesIO(p.stdout)) as image:
        if image.size!=(width,width*7//5):raise ValueError('Unexpected V3 canvas dimensions')
        return image.convert('RGB')

@lru_cache(maxsize=2)
def foil_shader(templates, group):
    filename='build_foil.py' if group=='baby-201-250' else 'foil_material.py'
    path=Path(templates)/group/'native'/filename
    spec=importlib.util.spec_from_file_location('batch03_'+group.replace('-','_'),path)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.master

def regular_front(old, native, zones, scale):
    output=old.copy()
    for box in zones:
        box=tuple(i*scale for i in box)
        output.paste(native.crop(box),box[:2])
    return output

def foil_front(templates, group, is_personality, old_regular,new_regular,old_foil,zones,scale):
    shader=foil_shader(str(templates),group)
    before=shader(old_regular,is_personality)[0]
    after=shader(new_regular,is_personality)[0]
    a=np.asarray(before);b=np.asarray(after);current=np.asarray(old_foil);result=current.copy()
    allowed=np.zeros(a.shape[:2],dtype=bool)
    for box in zones:
        x,y,r,d=box
        allowed[max(0,y-8)*scale:min(1484,d+8)*scale,max(0,x-8)*scale:min(1060,r+8)*scale]=True
    delta=np.any(a!=b,axis=2)
    if np.any(delta & ~allowed):raise ValueError('Foil changed outside the artwork or game fields')
    if delta.any() and np.all(a==current,axis=2)[delta].mean()<.985:
        raise ValueError('The live foil differs from the approved brushed material')
    result[delta]=b[delta]
    return Image.fromarray(result)

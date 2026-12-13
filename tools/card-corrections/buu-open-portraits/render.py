"""Rebuild the eight opened Buu Saga fronts against the catalogued lossless baselines."""
import argparse
import hashlib
import json
import subprocess
import tempfile
from copy import deepcopy
from pathlib import Path

import numpy as np
from lxml import etree
from PIL import Image, ImageChops, ImageDraw, ImageOps

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
NS = '{http://www.w3.org/2000/svg}'
HREF = '{http://www.w3.org/1999/xlink}href'
NATIVE = 'tools/card-corrections/dbz-hi-tech-no-silhouettes/native/'
CARDS = json.loads((HERE / 'artwork.json').read_text())
RAMPS = {
    'amber': ['48200d','70330f','9d4e16','c67624','e79f42','f9c267','ffdf93'],
    'gold': ['4e2c0e','7e4715','a8681a','ca8a28','e6ab3f','f9d16b','ffea9e'],
    'ochre': ['4a2910','714118','96602b','bf8136','ddb14f','f4cd76','ffe2a0'],
    'rose': ['450f43','6b1954','90275f','ae396d','d15586','fa84aa','ffc4d0'],
}
WINDOW = (0,145,813,899)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Renderer:
    def __init__(self, roots, cache):
        self.roots = roots
        self.cache = cache
        self.patches = {row['native']:row for row in json.loads(self.source(NATIVE + 'patches.json').read_text())}

    def source(self, relative):
        for base in self.roots:
            path = base / relative
            if path.is_file():
                return path
        row = self.patches.get(relative)
        if not row:
            raise FileNotFoundError(relative)
        base = Image.open(self.source(row['original'])).convert('RGBA')
        patch = Image.open(self.source(row['patch'])).convert('RGBA')
        base.paste(patch, tuple(row['xy']), patch.getchannel('A'))
        assert hashlib.sha256(base.tobytes()).hexdigest() == row['rgba_sha256']
        path = self.cache / Path(relative).name
        base.save(path)
        return path

    def resolve_svg(self, relative):
        tree = etree.parse(str(self.source(relative)))
        for el in tree.xpath('//*[local-name()="image"]'):
            href = el.get(HREF)
            if href and not href.startswith(('#','data:')):
                resolved = ((ROOT / relative).parent / href).resolve().relative_to(ROOT)
                el.set(HREF, str(self.source(str(resolved))))
        return tree

    def raster(self, root, name, scale):
        path = self.cache / f'{name}-{scale}.png'
        if not path.exists():
            svg = path.with_suffix('.svg')
            svg.write_bytes(etree.tostring(root))
            subprocess.run(['inkscape', str(svg), '-w', str(1060*scale), '-o', str(path)], check=True,
                           stderr=subprocess.DEVNULL)
        return Image.open(path).convert('RGBA')

    def native_art(self, row, scale):
        n = row['number']
        tree = etree.parse(str(self.source(row['nativeMaster'])))
        scene = tree.xpath('//*[@id="full-bleed-artwork"]')[0]
        images = scene.xpath('.//*[local-name()="image"]')
        for el in images:
            ref = ((ROOT / row['nativeMaster']).parent / el.get(HREF)).resolve().relative_to(ROOT)
            el.set(HREF,str(self.source(str(ref))))
        root = etree.Element(NS+'svg', nsmap={None:NS[1:-1]}, width='1060',height='1484',viewBox='0 0 1060 1484')
        background = deepcopy(images[0])
        for element in list(scene):
            if element is not images[0]:
                root.append(deepcopy(element))
        fg = self.raster(root,f'foreground-{n}',scale)
        if n != 198:
            return fg, None
        root.clear()
        root = etree.Element(NS+'svg', nsmap={None:NS[1:-1]}, width='1060',height='1484',viewBox='0 0 1060 1484')
        root.append(background)
        return fg,self.raster(root,f'background-{n}',scale).convert('RGB')

    def protected_window(self,scale):
        frame_svg = str((HERE/'layers/protected-frame.svg').relative_to(ROOT))
        frame = self.raster(self.resolve_svg(frame_svg), 'frame', scale)
        bounds = tuple(v*scale for v in WINDOW)
        mask = Image.new('L', frame.size)
        draw = ImageDraw.Draw(mask)
        for x1,y1,x2,y2 in [(0,145,813,852),(0,852,811,899)]:
            draw.rectangle((x1*scale,y1*scale,x2*scale-1,y2*scale-1),fill=255)
        return ImageChops.multiply(mask,ImageOps.invert(frame.getchannel('A'))).crop(bounds)

    def compose(self,row,scale,old):
        bounds = tuple(v*scale for v in WINDOW)
        mask = self.protected_window(scale)
        window = old.crop(bounds).convert('RGB')
        kind = row['treatment']
        if kind=='approved-goku':
            approved = Image.open(HERE/'layers/160-approved-art.webp').convert('RGB')
            # At print size retain the high-frequency detail of the full-size native foreground.
            original = Image.open(self.source('public'+row['baselines']['image'].split('?')[0])).convert('RGB').crop(WINDOW)
            if scale==1:
                paint=approved
            else:
                delta = np.asarray(approved,dtype=np.int16)-np.asarray(original,dtype=np.int16)
                high = np.array(window,dtype=np.float32)
                for channel in range(3):
                    adjustment=Image.fromarray(delta[:,:,channel].astype(np.float32))
                    high[:,:,channel]+=np.asarray(adjustment.resize(window.size,Image.Resampling.BICUBIC))
                paint=Image.fromarray(np.clip(high,0,255).astype('uint8'))
        elif kind=='approved-buu':
            relative=str((HERE/'layers/200-art.svg').relative_to(ROOT))
            paint=self.raster(self.resolve_svg(relative),'approved-buu',scale).convert('RGB').crop(bounds)
        else:
            foreground, backing=self.native_art(row,scale)
            if kind=='existing-babidi':
                paint=color_existing_babidi(window,foreground.crop(bounds),row,scale)
            else:
                if backing is not None:
                    window=backing.crop(bounds)
                paint=add_rear(window,row,self.source(row['rear']),scale)
                if backing is not None:
                    dx,dy=row['foregroundOffset']
                    factor=row['foregroundScale']
                    foreground=foreground.resize(tuple(round(v*factor) for v in foreground.size),Image.Resampling.LANCZOS)
                    placed=Image.new('RGBA',old.size)
                    placed.paste(foreground,(dx*scale,dy*scale))
                    fg=placed.crop(bounds)
                    paint.paste(fg, (0,0),fg.getchannel('A'))
                else:
                    paint=Image.composite(old.crop(bounds),paint,foreground.getchannel('A').crop(bounds))
        result=old.copy()
        result.paste(paint, (bounds[0],bounds[1]),mask)
        return result

def ink(values,palette):
    ramp=np.array([tuple(bytes.fromhex(color)) for color in RAMPS[palette]],dtype=np.float32)
    indices=np.arange(len(ramp))*255/(len(ramp)-1)
    lut=np.stack([np.interp(np.arange(256),indices,ramp[:,i]) for i in range(3)],axis=-1).astype(np.float32)
    return lut[np.clip(values,0,255).astype('uint8')]

def blend(base,paint,amount):
    amount=amount[...,None]
    return base*(1-amount)+paint*amount

def add_rear(window,row,source,scale):
    base=np.asarray(window,dtype=np.float32)
    luminance=np.asarray(window.convert('L'),dtype=np.float32)
    x,y,w,h=row['rect']
    qx,qy=row['face']
    yy,xx=np.ogrid[0:window.height,0:window.width]
    xx=xx.astype('float32')/scale
    yy=yy.astype('float32')/scale+WINDOW[1]
    distance=((xx-qx)/(w*.89))**2+((yy-qy)/(h*.71))**2
    field=np.clip(1-distance,0,1)**1.65
    washed=blend(base,ink(luminance,row['palette']),field*.84)
    cut=Image.open(source).convert('RGBA').resize((w*scale,h*scale),Image.Resampling.LANCZOS)
    layer=Image.new('RGBA',window.size)
    layer.paste(cut,(x*scale,(y-WINDOW[1])*scale))
    alpha=np.asarray(layer.getchannel('A'),dtype=np.float32)/255
    tones=np.asarray(layer.convert('L'),dtype=np.float32)
    expression=np.exp(-(((xx-qx)/(w*.36))**2+((yy-qy)/(h*.28))**2))
    dissolve=np.clip((y+h-yy)/(h*.48),0,1)
    side_fade=np.clip((1.18-np.sqrt(distance))/.49,0,1)
    resistance=np.interp(luminance,[0,35,80,150,220,255],[.49,.63,.87,.96,.75,.50]).astype('float32')
    density= (.78*resistance+.17+.13*expression)*dissolve*side_fade
    colored=ink(tones,row['palette'])+(luminance[...,None]-120)*.12
    return Image.fromarray(np.clip(blend(washed,colored,np.clip(alpha*density,0,1)),0,255).astype('uint8'))

def color_existing_babidi(window,foreground,row,scale):
    base=np.asarray(window,dtype=np.float32)
    # The supporting profile is already present in the native master. Trace around the main hood
    # and raised fingers so the secondary and its blast receive ink while the hands stay in front.
    edge=[(548,192),(574,201),(596,218),(612,251),(616,301),(631,339),(645,350),
          (654,347),(651,381),(650,424),(665,439),(690,467),(701,462),(720,439),
          (747,410),(772,392),(785,393),(786,409),(775,434),(756,464),(729,494),
          (708,512),(695,531),(724,546),(813,524),(813,145),(548,145)]
    silhouette=Image.new('L',window.size)
    ImageDraw.Draw(silhouette).polygon([(x*scale,(y-WINDOW[1])*scale) for x,y in edge],fill=255)
    mask=np.asarray(silhouette,dtype=np.float32)/255
    yy,xx=np.ogrid[0:window.height,0:window.width]
    xx=xx.astype('float32')/scale; yy=yy.astype('float32')/scale+WINDOW[1]
    cool=np.clip((np.maximum(base[:,:,1],base[:,:,2])-base[:,:,0]+19)/32,0,1)
    opacity=mask*np.maximum(cool,np.array(foreground.getchannel('A'),dtype=np.float32)/255*.65)
    opacity*=np.clip((585-yy)/117,0,1)*np.clip((xx-534)/56,0,1)
    shade=np.array(window.convert('L'),dtype=np.float32)
    return Image.fromarray(np.clip(blend(base,ink(shade,row['palette']),opacity*.88),0,255).astype('uint8'))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--asset-root',type=Path,action='append',default=[])
    parser.add_argument('--cache',type=Path)
    parser.add_argument('--numbers',nargs='*',type=int)
    parser.add_argument('--scale',type=int,choices=[1,2],nargs='+',default=[1,2])
    parser.add_argument('--output',type=Path,default=ROOT)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as temporary:
        cache=args.cache or Path(temporary)
        cache.mkdir(parents=True,exist_ok=True)
        renderer=Renderer([ROOT,*args.asset_root],cache)
        exports=[]
        for row in CARDS:
            if args.numbers and row['number'] not in args.numbers:
                continue
            for scale in args.scale:
                field='image' if scale==1 else 'downloadImage'
                before=row['baselines'][field]
                src=renderer.source('public'+before.split('?')[0])
                assert digest(src).startswith(before.split('?v=')[1])
                old=Image.open(src).convert('RGB')
                assert old.size==(1060*scale,1484*scale)
                result=renderer.compose(row,scale,old)
                delta=ImageChops.difference(result,old)
                box=delta.getbbox()
                assert box and box[0]>=0 and box[1]>=145*scale and box[2]<=813*scale and box[3]<=899*scale
                relative='public'+before.split('?')[0].replace('.webp','-opened.webp')
                dest=args.output/relative;dest.parent.mkdir(parents=True,exist_ok=True)
                result.save(dest,lossless=True,method=4)
                with Image.open(dest) as decoded:
                    assert not ImageChops.difference(decoded.convert('RGB'),result).getbbox()
                file_hash=digest(dest)
                exports.append(dict(number=row['number'],field=field,before=before,after=relative[6:]+'?v='+file_hash[:12],
                                    path=relative,sha256=file_hash,size=list(old.size),changedBounds=list(box)))
                print(row['number'],field,box,flush=True)
        if len(exports)==16:
            (HERE/'exports.json').write_text(json.dumps(exports,indent=2)+'\n')

if __name__=='__main__':
    main()

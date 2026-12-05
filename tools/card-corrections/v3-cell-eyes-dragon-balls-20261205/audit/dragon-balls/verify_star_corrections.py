"""Verify the handoff against the untouched pre-update repository images.

Usage: python verify_star_corrections.py --repo /path/to/dragonball --bundle /path/to/extracted-zip
Run before replacing the repository's original images.
"""
from pathlib import Path
from hashlib import sha256
import argparse,gzip,json,re
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from lxml import etree as E

EXPECTED={3:[(0,-.25),(-.29,.28),(.29,.28)],5:[(0,-.40),(-.30,0),(.30,0),(-.30,.44),(.30,.44)],6:[(-.30,-.36),(.30,-.36),(-.43,.17),(.43,.17),(0,.48),(0,0)]}
sha=lambda b:sha256(b).hexdigest()

def polygons(raw):
    root=E.fromstring(raw)
    orb=root.xpath('//*[@id="dragon-ball-left-emblem"]')[0]
    cx,cy=map(float,orb.get('data-center').split());r=float(orb.get('data-radius'))
    g=root.xpath('//*[@id="dragon-ball-emblem-stars"]')[0]
    points=[]
    for node in g:
        p=[tuple(map(float,v.split(','))) for v in node.get('points').split()]
        t=node.get('transform','')
        if t:
            match=re.fullmatch(r'translate\(([-.\d]+)[ ,]+([-.\d]+)\)',t)
            assert match,t
            dx,dy=map(float,match.groups());p=[(x+dx,y+dy) for x,y in p]
        points.append(p)
    return points,(cx,cy,r)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',required=True,type=Path)
    parser.add_argument('--bundle',required=True,type=Path)
    parser.add_argument('--updated-root',type=Path,help='Root containing the published public/ images (defaults to the handoff bundle).')
    args=parser.parse_args();root=args.repo;bundle=args.bundle
    updated_root=args.updated_root or bundle
    audit=bundle/'audit/dragon-balls';native=bundle/'native-source/dragon-balls'
    release=json.loads((audit/'release.json').read_text())
    count=0
    for row in release['cards']:
        cid=row['id']
        old=gzip.decompress((audit/'before-native'/(cid+'.svg.gz')).read_bytes())
        new=(native/'exact-native'/(cid+'.svg')).read_bytes()
        assert sha(old)==row['before_native_sha256']
        assert sha(new)==row['after_native_sha256']
        restored=new.decode()
        for edit in reversed(row['reversible_edits']):
            assert restored.count(edit['after'])==1
            restored=restored.replace(edit['after'],edit['before'],1)
        assert restored.encode()==old,(cid,'non-placement source changed')
        expected_portable=new.decode()
        for before,after in row['href_rewrites']:
            expected_portable=expected_portable.replace('href="'+before+'"','href="'+after+'"')
        assert expected_portable.encode()==(native/'masters'/(cid+'.svg')).read_bytes()
        before_polys,_=polygons(old);after_polys,(cx,cy,r)=polygons(new)
        assert len(after_polys)==row['star_count']
        for poly,(ex,ey) in zip(after_polys,EXPECTED[len(after_polys)]):
            x=sum(p[0] for p in poly)/10;y=sum(p[1] for p in poly)/10
            assert abs(x-(cx+ex*r))<.00001 and abs(y-(cy+ey*r))<.00001
        for export in row['exports']:
            before=(root/export['path']).read_bytes();after=(updated_root/export['path']).read_bytes()
            assert sha(before)==export['before_sha256'],(cid,'baseline changed')
            assert sha(after)==export['after_sha256']
            a=np.array(Image.open(root/export['path']).convert('RGB'))
            b=np.array(Image.open(updated_root/export['path']).convert('RGB'))
            assert a.shape==b.shape
            scale=b.shape[1]//1060
            allowed=Image.new('L',(b.shape[1],b.shape[0]),0);draw=ImageDraw.Draw(allowed)
            for poly in before_polys+after_polys:draw.polygon([(x*scale,y*scale) for x,y in poly],fill=255)
            # Includes the original export's antialias/Lanczos fringe only.
            allowed=np.array(allowed.filter(ImageFilter.MaxFilter(9)))>0
            changed=np.any(a!=b,axis=2)
            assert not np.any(changed & ~allowed),(cid,'pixels beyond star silhouettes changed')
            assert int(changed.sum())==export['changed_pixels']
            count+=1
    for asset in (native/'assets').iterdir():assert sha(asset.read_bytes())==asset.stem
    assert len(release['cards'])==17 and count==34
    print('Verified 17 native compositions and 34 lossless exports; zero changes outside star silhouettes and antialias fringes.')

if __name__=='__main__':main()

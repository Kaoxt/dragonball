"""Make localized lossless star edits while retaining all unrelated pixels."""
from pathlib import Path
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
import gzip, json, os, re, shutil, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from lxml import etree as E
from star_layout import change, geometry, OFFSETS, REVISION

WORK = Path(__file__).resolve().parent
ROOT = WORK/'dragonball'
OUT = WORK/'star-corrections-v2'
ROI = (5,765,255,1015)
MAP = json.loads((WORK/'star-source-map.json').read_text())
raw_catalog=(ROOT/'public/cards/catalog.js').read_text()
CATALOG=json.loads(raw_catalog[raw_catalog.index('['):raw_catalog.rindex(']')+1])
sha=lambda p: sha256(p.read_bytes()).hexdigest()


def write_json(path, obj):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(obj,indent=2)+'\n')


def render(raw, source, folder, name, scale=2):
    tree=E.fromstring(raw.encode())
    for node in tree.xpath('//*[local-name()="image"]'):
        key='{http://www.w3.org/1999/xlink}href' if node.get('{http://www.w3.org/1999/xlink}href') else 'href'
        href=node.get(key)
        if href and not href.startswith(('data:','#')):
            p=(source.parent/href).resolve()
            assert p.is_file(),p
            node.set(key,str(p))
    svg,png=folder/(name+'.svg'),folder/(name+'.png')
    svg.write_bytes(E.tostring(tree))
    subprocess.run(['inkscape',str(svg),'--export-area='+':'.join(map(str,ROI)),
                    '--export-width='+str(250*scale),'--export-filename='+str(png)],
                   check=True,capture_output=True,timeout=120,
                   env={**os.environ,'OMP_NUM_THREADS':'1','INKSCAPE_PROFILE_DIR':str(folder/'inkscape')})
    return Image.open(png).convert('RGB')


def portable(raw, source):
    rewrites=[]
    root=E.fromstring(raw.encode())
    for node in root.iter():
        href=node.get('{http://www.w3.org/1999/xlink}href') or node.get('href')
        if href and not href.startswith(('data:','#')):
            src=(source.parent/href).resolve()
            assert src.is_file(),src
            name=sha(src)+src.suffix
            dst=OUT/'native/assets'/name
            if not dst.exists(): shutil.copyfile(src,dst)
            assert sha(src)==sha(dst)
            new='../assets/'+name
            if (href,new) not in rewrites:
                raw=raw.replace('href="'+href+'"','href="'+new+'"')
                rewrites.append((href,new))
    return raw,rewrites


def process(card):
    cid=card['id']; src=ROOT/MAP[cid]
    folder=OUT/'work'/cid;folder.mkdir(parents=True,exist_ok=True)
    before=src.read_text();after,edits=change(before)
    assert edits and change(after)[1]==[]
    record=folder/'record.json'
    if record.exists():
        saved=json.loads(record.read_text())
        assert saved['before_native_sha256']==sha(src)
        assert saved['after_native_sha256']==sha256(after.encode()).hexdigest()
        assert all(sha(OUT/e['file'])==e['after_sha256'] for e in saved['exports'])
        print(cid,'previously verified',flush=True)
        return saved
    restored=after
    for edit in reversed(edits):restored=restored.replace(edit['after'],edit['before'],1)
    assert restored==before
    (OUT/'exact-native'/(cid+'.svg')).write_text(after)
    (OUT/'audit/before-native'/(cid+'.svg.gz')).write_bytes(gzip.compress(src.read_bytes(),mtime=0))
    port,rewrites=portable(after,src)
    (OUT/'native/masters'/(cid+'.svg')).write_text(port)
    a,b=[render(raw,src,folder,name) for raw,name in [(before,'before'),(after,'after')]]
    native_delta=np.any(np.array(a)!=np.array(b),axis=2)
    context=Image.open(ROOT/('public'+card['downloadImage'].split('?')[0])).convert('RGB')
    row={'id':cid,'set':card['set'],'number':card['number'],'star_count':int(card['name'][-1]),
         'source_path':MAP[cid],'before_native_sha256':sha(src),
         'after_native_sha256':sha(OUT/'exact-native'/(cid+'.svg')),
         'portable_native_sha256':sha(OUT/'native/masters'/(cid+'.svg')),
         'href_rewrites':rewrites,'reversible_edits':edits,
         'before_centers':geometry(before)[2],'after_centers':geometry(after)[2],
         'unrelated_native_bytes_unchanged':True,'exports':[]}
    for field,sub in [('image','display'),('downloadImage','lossless')]:
        path=ROOT/('public'+card[field].split('?')[0]); old=Image.open(path).convert('RGB')
        scale=old.width//1060
        assert scale in (1,2) and old.size==(1060*scale,1484*scale)
        box=tuple(v*scale for v in ROI)
        rendered=[]
        native_1x=scale==1 and cid.startswith(('majin-buu-','kid-buu-'))
        candidates=[render(raw,src,folder,name+'1',1) for raw,name in [(before,'before'),(after,'after')]] if native_1x else (a,b)
        for im in candidates:
            if scale==1 and not native_1x:
                full=context.copy()
                region=np.array(context.crop(tuple(v*2 for v in ROI)))
                region[native_delta]=np.array(im)[native_delta]
                full.paste(Image.fromarray(region),(ROI[0]*2,ROI[1]*2))
                im=full.resize(old.size,Image.Resampling.LANCZOS).crop(box)
            rendered.append(np.array(im,dtype=np.int16))
        oa,na=rendered; affected=np.any(oa!=na,axis=2)
        assert not affected[:8].any() and not affected[-8:].any() and not affected[:,:8].any() and not affected[:,-8:].any()
        actual=np.array(old.crop(box),dtype=np.int16)
        residual=int(np.abs(actual-oa)[affected].max())
        assert residual<=4,(cid,field,'native baseline mismatch',residual)
        patch=actual.copy()
        patch[affected]=np.clip(actual[affected]+na[affected]-oa[affected],0,255)
        original=np.array(old);result=original.copy()
        result[box[1]:box[3],box[0]:box[2]]=patch.astype(np.uint8)
        allowed=np.zeros(result.shape[:2],dtype=bool)
        allowed[box[1]:box[3],box[0]:box[2]]=affected
        changed=np.any(result!=original,axis=2)
        assert not np.any(changed & ~allowed)
        dst=OUT/sub/(cid+'.webp')
        Image.fromarray(result).save(dst,format='WEBP',lossless=True,method=6,exact=True)
        assert np.array_equal(np.array(Image.open(dst).convert('RGB')),result)
        maskpath=OUT/'audit/masks'/(cid+'-'+str(scale)+'x.png')
        Image.fromarray(affected.astype(np.uint8)*255).save(maskpath)
        ys,xs=np.where(changed)
        row['exports'].append({'field':field,'path':str(path.relative_to(ROOT)),
            'file':str(dst.relative_to(OUT)),'before_url':card[field],
            'before_sha256':sha(path),'after_sha256':sha(dst),'size':list(old.size),
            'changed_pixels':int(changed.sum()),'pixels_changed_outside_star_delta':0,
            'changed_bounds':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],
            'native_baseline_max_channel_error':residual,'lossless_round_trip':True,
            'render_method':'native-'+str(scale)+'x' if scale==2 or native_1x else 'native-2x-to-1x-lanczos',
            'mask':str(maskpath.relative_to(OUT)),'mask_sha256':sha(maskpath)})
    write_json(folder/'record.json',row)
    print(cid,'verified',flush=True)
    return row


def main():
    for folder in ['native/masters','native/assets','exact-native','display','lossless','audit/before-native','audit/masks']:
        (OUT/folder).mkdir(parents=True,exist_ok=True)
    selected=[c for c in CATALOG if c['type']=='Dragon Ball' and c['name'].endswith((' 3',' 5',' 6'))]
    assert {c['id'] for c in selected}==set(MAP)
    # Shared assets are copied before workers to avoid concurrent file writes.
    for c in selected:
        src=ROOT/MAP[c['id']]; portable(src.read_text(),src)
    with ThreadPoolExecutor(max_workers=3) as pool: rows=list(pool.map(process,selected))
    release={'revision':REVISION,'status':'Prepared handoff; not published',
             'scope':'Every catalog Dragon Ball 3, 5 and 6, including Kid Buu; left orb star placement only.',
             'card_count':len(rows),'image_count':sum(len(r['exports']) for r in rows),
             'normalized_offsets':OFFSETS,'cards':rows}
    write_json(OUT/'release.json',release)
    print('Complete',len(rows),'cards',flush=True)


if __name__=='__main__':main()

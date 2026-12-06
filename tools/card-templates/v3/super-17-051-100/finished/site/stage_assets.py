"""Copy the verified image assets and import data to a staging directory using either release ZIP."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output',type=Path,required=True)
    args=p.parse_args()
    root=Path(__file__).resolve().parents[1]
    files=json.loads((root/'site/asset-files.json').read_text())
    dest=args.output.resolve()
    for entry in files:
        src=root/entry['source']
        if not src.is_file():raise SystemExit('Image missing: '+str(src))
        if sha256(src.read_bytes()).hexdigest()!=entry['sha256']:raise SystemExit('Image changed: '+str(src))
    for entry in files:
        src=root/entry['source'];out=dest/entry['destination']
        out.parent.mkdir(parents=True,exist_ok=True)
        if out.resolve()==src.resolve():continue
        temp=out.with_suffix('.part');shutil.copyfile(src,temp);temp.replace(out)
    for name in ['catalog-additions.json','artwork-variants.json']:
        out=dest/name
        if out.resolve()!=(root/'site'/name).resolve():shutil.copyfile(root/'site'/name,out)
    print(f'Staged {len(files)} verified WebP images and both card indexes at {dest}.')
if __name__=='__main__':main()

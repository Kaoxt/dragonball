from pathlib import Path
from tempfile import TemporaryDirectory
import json,subprocess,shutil,zipfile,hashlib
with TemporaryDirectory() as t:
 p=Path(t);pack=p/'package';repo=p/'site';repo.mkdir()
 with zipfile.ZipFile('/mnt/data/Baby-Saga-301-and-Extras-Codex.zip') as z:z.extractall(pack)
 h=json.loads(next(pack.rglob('integration-files.json')).read_text())
 for row in h:
  dst=repo/row['path'];dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(Path('cards')/row['before_file'],dst)
 for i in range(2):
  subprocess.run(['python',str(pack/'install.py'),str(repo)],check=True)
  assert all(hashlib.sha256((repo/r['path']).read_bytes()).hexdigest()==r['after_sha256'] for r in h)
 print('Verified install and reinstall of all',len(h),'files',flush=True)

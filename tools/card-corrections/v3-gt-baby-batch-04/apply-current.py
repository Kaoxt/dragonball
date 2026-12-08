"""Run the unchanged package installer after the three Batch 03 holds were completed."""
import importlib.util
from pathlib import Path
import sys

bundle=Path(__file__).resolve().parent/'package'
sys.path.insert(0,str(bundle))
spec=importlib.util.spec_from_file_location('batch04_installer',bundle/'apply.py')
installer=importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)
original_prior=installer.prior_test
original_python=installer.python_history

def prior_test(repo):
    helper='tests/helpers/pre-gt-baby-final-three.js'
    if (repo/helper).is_file():
        return helper,'tests/gt-baby-final-three.test.js'
    return original_prior(repo)

def python_history(repo):
    path='tools/test_card_type_references.py'
    source=(repo/path).read_text()
    previous='for revision in (final_three_history, batch03_history, batch_history, portrait_history):'
    if previous not in source:
        return original_python(repo)
    setup="        batch04_index = ROOT / 'tools/card-corrections/v3-gt-baby-batch-04/integration-files.json'\n        batch04_history = {row['path']: row for row in json.loads(batch04_index.read_text())}\n\n"
    source=installer.once(source,'        def before_portrait(name):',setup+'        def before_portrait(name):')
    source=installer.once(source,previous,'for revision in (batch04_history, final_three_history, batch03_history, batch_history, portrait_history):')
    return path,source.encode()

installer.prior_test=prior_test
installer.python_history=python_history
installer.main()

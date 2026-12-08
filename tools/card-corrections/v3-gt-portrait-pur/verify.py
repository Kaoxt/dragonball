from pathlib import Path
import hashlib
import json
import xml.etree.ElementTree as E

base = Path(__file__).resolve().parent
root = base.parents[2]
release = json.loads((base / 'release.json').read_text())
cards = {c['id']: c for c in json.JSONDecoder().raw_decode((root/'public/cards/catalog.js').read_text().split('=',1)[1].lstrip())[0]}
def check_hash(path, expected):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == expected, path
for row in release['cards']:
    for field in ('siteMaster','master'):
        path = root / row[field]
        check_hash(path, row[field+'Sha256'])
        svg = E.parse(path)
        pur = svg.find(".//*[@id='pur-value']")
        number = svg.find(".//*[@id='concept-pur-number']")
        fixed = row['printedPur']
        assert pur.get('data-state') == ('backer' if fixed is None else 'filled')
        assert (number.get('aria-label') if number is not None else None) == (str(fixed) if fixed is not None else None)
        selected = svg.find(".//*[@id='selected-backer']")
        backed = svg.find(".//*[@id='backed-pur']")
        if field == 'siteMaster':
            assert selected is None and backed is None
        else:
            assert selected is not None and selected.get('data-backer-id') == row['selectedBacker']
            if fixed is None:
                assert backed is not None and backed.get('aria-label') == str(cards[row['selectedBacker']]['gtBacker']['pur'])
            else:
                assert backed is None
        for el in svg.iter():
            for attr, value in el.attrib.items():
                if attr.split('}')[-1] == 'href' and not value.startswith(('#','data:')):
                    assert (path.parent / value).resolve().is_file(), (path,value)
        if row.get('art'):
            art = svg.find(".//*[@id='authored-illustration']")
            assert (path.parent/art.get('{http://www.w3.org/1999/xlink}href')).resolve() == (root/row['art']).resolve()
            assert abs(row['placement']['opticalCenter'] - 414.875) < 1
    if row.get('art'):
        check_hash(root / row['art'], row['artSha256'])

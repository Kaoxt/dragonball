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

audit = {r['id']: r for r in json.loads((base/'printed-game-fields.json').read_text())}
def element(svg, ident):
    return svg.find(f".//*[@id='{ident}']")
def native_backer(svg, ident, component):
    group = element(svg, ident)
    assert group is not None and group.get('aria-label') == component['text'], ident
    assert [p.get('d') for p in group] == [p['d'] for p in component['paths']], ident

for row in release['cards']:
    if not row['gameFieldsRevised']:
        continue
    rec = audit[row['id']]
    card = cards[row['id']]
    backing = cards[row['selectedBacker']]['gtBacker']
    high = card['gtHiTech']
    for field in ('siteMaster','master'):
        doc = E.parse(root/row[field])
        native = doc.getroot()
        selected = field == 'master'
        pur_value = rec['printedPUR']
        assert native.get('data-pur') == (None if pur_value is None else str(pur_value))
        meta = json.loads(element(doc,'backer-data').text)
        assert meta['fixed_stages'] == rec['printedStages']
        assert meta['fixed_pur'] == pur_value
        assert meta['inherit'] == high['inherit']
        assert meta['fixed_power'] == (None if rec['printedPowerIsBlank'] else rec['printedPower'])
        for i, value in enumerate(rec['printedStages']):
            row_group = element(doc, f'power-stage-{i}')
            digit = element(doc, f'power-stage-value-{i}')
            assert digit.get('data-stage-index') == str(i)
            assert row_group.get('data-stage-value') == (None if value is None else str(value))
            if value is None:
                assert digit.get('data-state') == 'backer' and len(digit) == 0
                assert digit.get('data-backer-slot') == str(i)
            else:
                assert digit.get('data-state') == 'filled' and 'data-backer-slot' not in digit.attrib
                assert digit.get('aria-label') == f'{value:,}' == element(doc,f'stage-ink-{i}').get('aria-label')
            if selected and value is None:
                native_backer(doc,f'backed-stage-{i}',backing['native']['stages'][i])
            else:
                assert element(doc,f'backed-stage-{i}') is None
        power_group = element(doc,'rules')
        words = ' '.join(n.get('aria-label') for n in power_group if n.get('id','').startswith('rules-line-'))
        assert words == rec['printedPower']['rules'], row['id']
        assert power_group.get('data-state') == ('backer' if rec['printedPowerIsBlank'] else 'filled')
        if rec['printedPowerIsBlank']:
            assert len(power_group) == 0
        if selected and rec['printedPowerIsBlank']:
            native_backer(doc,'backed-power',backing['native']['power'])
        else:
            assert element(doc,'backed-power') is None

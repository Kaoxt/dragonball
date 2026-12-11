"""Verify native exports and write the standalone site additions for this numbered batch."""
from hashlib import sha256
from build_catalog import ROOT, read, write, ready_images, row

def main():
    cards = read(ROOT / 'cards.json')
    review = read(ROOT / 'rules-review.json')
    foil_records = {x['number']: x['exports'] for x in read(ROOT / 'foil/finish-audit.json')['cards']}
    entries = []
    files = []
    for card in cards:
        urls, paths = ready_images(card)
        item = row(card, review)
        item.update(urls)
        if card['number'] in foil_records:
            for key, field, folder in [('image', 'foilImage', 'assets/cards/foil'), ('download', 'foilDownloadImage', 'assets/cards/downloads/foil')]:
                local = ROOT / card['finishes']['foil'][key]
                digest = sha256(local.read_bytes()).hexdigest()
                assert digest == foil_records[card['number']][key]['sha256']
                dest = f'{folder}/{local.name}'
                item[field] = '/' + dest + '?v=' + digest[:12]
                paths.append(dict(destination=dest, sha256=digest))
        entries.append(item)
        files.extend(paths)
    assert [int(v['number']) for v in entries] == list(range(201, 251))
    assert len(files) == 116
    assert len({f['destination'] for f in files}) == 116
    assert sum('foilImage' in entry for entry in entries) == 8
    assert sum('gtBacker' in entry for entry in entries) == 5
    for entry in files:
        entry['source'] = 'public/' + entry['destination']
    write(ROOT/'site/catalog-additions.json', entries)
    write(ROOT/'site/asset-files.json', files)

if __name__ == '__main__':
    main()

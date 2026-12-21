"""Validate the fixed V3 SVG text components and visible-ink anchors."""
from pathlib import Path
from lxml import etree as E
import hashlib, json
from middle_label_v3 import label
from personality_levels import validate_level

REVISION = '2026-11-01-fixed-native-text-components'
ANCHORS = {'card-title': (529.5, 79), 'card-category': (529.5, 908.5),
           'footer-text-block': (529.5, 1409.5)}


def geometry(element):
    """Ignore documentation and namespace serialization; retain all painted geometry."""
    attrs = tuple(sorted((k, v) for k, v in element.attrib.items()
                         if not k.startswith('data-') and k not in {
                             '{http://www.inkscape.org/namespaces/inkscape}groupmode',
                             '{http://www.inkscape.org/namespaces/inkscape}label'}))
    return E.QName(element).localname, attrs, tuple(geometry(c) for c in element)


def validate(root, bounds):
    validate_level(root)
    if root.xpath('//*[local-name()="text"]'):
        raise ValueError('V3 type must use retained native outlined paths')
    category = root.xpath('//*[@id="card-category"]')[0]
    expected, _ = label(category.get('aria-label'))
    anchors=dict(ANCHORS)
    land=category.get('aria-label')=='LOCATION'
    if land:
        expected.set('transform','translate(212 -223.333333333333) '+expected.get('transform'))
        anchors={'card-category':(741.5,685.166666666667),'card-title':(741.5,79),'footer-text-block':(741.5,985.5)}
    if category.get('aria-label')=='SENSEI':
        from sensei_details_v3 import CATEGORY_ANCHOR
        dx=CATEGORY_ANCHOR[0]-529.5
        expected.set('transform',f'translate({dx:.12f} 0) '+expected.get('transform'))
        anchors['card-category']=CATEGORY_ANCHOR
    if geometry(category) != geometry(expected):
        raise ValueError('Category differs from the fixed native V3 text SVG')
    for ident, (cx, cy) in anchors.items():
        x, y, w, h = bounds[ident]
        if ident == 'card-title':
            # V3 centers the letter band vertically; comma tails intentionally
            # fall below it. Verify the outlined glyph geometry using that rule.
            group=root.xpath('//*[@id="card-title"]')[0]
            if group.get('data-title-lines')=='2':
                if ' '.join(i.get('aria-label') for i in group)!=group.get('aria-label'):
                    raise ValueError('Split title is missing words')
                for child,target in zip(group,(58,100)):
                    lx,ly,lw,lh=bounds[child.get('id')]
                    if abs(lx+lw/2-cx)>.02 or abs(ly+lh/2-target)>4.5 or lx<149 or lx+lw>910:
                        raise ValueError('Incorrect position of split title')
                continue
            from title_width_v3 import center_title
            _, _, measured = center_title(root)
            if abs(x + w / 2 - cx) > .02 or abs(measured['dy']) > .02:
                raise ValueError('card-title: incorrect letter-band center')
            continue
        if abs(x + w / 2 - cx) > .02 or abs(y + h / 2 - cy) > .02:
            raise ValueError(f'{ident}: incorrect visible-ink center')
    for ident in ['footer-rarity', 'card-number']:
        x, y, w, h = bounds[ident]
        if abs(y + h / 2 - (985.5 if land else 1409.5)) > .02:
            raise ValueError(f'{ident}: incorrect footer vertical center')
    lines = {k: v for k, v in bounds.items() if k.startswith('rules-line-')}
    inherited_power = root.get('data-hi-tech')=='true' and bool(root.xpath('//*[@id="rules" and @data-state="inherited-from-backer"]'))
    if not (0 if inherited_power else 1) <= len(lines) <= 5:
        raise ValueError('Rules require one to five native text rows')
    for ident, (x, y, w, h) in lines.items():
        if land:
            if x<68 or x+w>1416 or y<741 or y+h>916: raise ValueError((ident,x,y,w,h))
        elif x < 50 or x + w > 1010 or y < 1000 or y + h > 1310:
            raise ValueError(f'{ident}: rules text extends beyond the approved safe area')
    return {'revision': REVISION, 'native_outlined_text': True,
            'fixed_category_svg_matches': True, 'visible_ink_anchors_verified': True,
            'rules_rows': len(lines)}


if __name__ == '__main__':
    import argparse
    from footer_spacing import bounds
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    a = p.parse_args()
    print(json.dumps(validate(E.parse(str(a.source)).getroot(), bounds(a.source))))

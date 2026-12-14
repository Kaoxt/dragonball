"""Give the retained V3 groups Inkscape layer names without changing stacking or artwork."""
from lxml import etree as ET
NS='http://www.inkscape.org/namespaces/inkscape'
ET.register_namespace('inkscape',NS)
LABELS={
  'background-brightness-trial-wrapper':'Card frame', 'original-site-frame':'Card frame',
  'retained-illustration':'Illustration','clean-native-artwork-rails':'Art frame',
  'power-stages-v3':'Power stages','gt-backer-stages':'GT backer stages',
  'shared-title-material':'Title brushstroke','card-title':'Title lettering',
  'level-badge-v3':'Level badge','shared-rules-component':'Rules panel',
  'shared-category-material':'Category brushstroke','middle-paint-art-edge-wrapper':'Category brushstroke',
  'card-category':'Category lettering','tokui-waza-smoky-backing':'Style mark shadow',
  'tokui-waza-symbol':'Style mark','red-tokui-waza-symbol':'Style mark','pur-brushstroke-horizontal':'Power-up rating',
  'shared-footer-material':'Footer brushstroke','footer-text-block':'GT branding',
  'saga-emblem':'Lost Episodes Saga emblem','footer-rarity':'Rarity','card-number':'Card number','rules':'Rules and power icon'}
def label_layers(root):
    for group in root.xpath('./*[local-name()="g"]'):
        name=LABELS.get(group.get('id'))
        if name:
            group.set('{'+NS+'}groupmode','layer')
            group.set('{'+NS+'}label',name)

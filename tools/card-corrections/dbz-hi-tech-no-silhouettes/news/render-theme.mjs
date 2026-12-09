import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalog} from '../../../../public/cards/catalog.js';
import {projectArtwork, projectCard} from './project-card.mjs';

const here = fileURLToPath(new URL('./', import.meta.url));
const assets = fileURLToPath(new URL('../../../../public/assets/news/alternate/', import.meta.url));
const publicRoot = fileURLToPath(new URL('../../../../public/', import.meta.url));
const cardBack = join(publicRoot, 'assets/dragon-ball-online-card-back.webp');
const layouts = [
  {
    name: 'decks', size: '462x180',
    originalHash: '56051a2bb9f62bc7cf168848c918f74e9804a3a70c31bb6f5d15e4e1774021a5',
    // The desk photograph falls into shadow at the lower edge.
    light: '0.97-0.80*pow(max(0,(j-137)/42),1.55)',
    faces: [
      ['trunks-194-gohan', [[361,23.6],[480.4,46.6],[422.1,266],[317.5,241]]],
      ['trunks-192-goku', [[219.5,26.1],[359.7,7.4],[387.0,245.5],[247.4,262.5]]],
    ],
  },
  {
    name: 'table', size: '657x454',
    originalHash: '53f5c1c9f547907e1522723605a01ac24c56d5c43469413f515b6da649a98a31',
    light: '0.94',
    // The photographed screen edge cuts across the cards held at the bottom.
    screen: 'polygon 62,30 607,13 611,21 588,439 0,422.4',
    // The far hand is fanned from right to left. The bezel masks its hidden upper edges.
    backs: [
      [[406,-34],[450,-37],[462,58],[415,60]],
      [[371,-32],[416,-34],[416,60],[370,62]],
      [[333,-32],[376,-32],[370,62],[324,63]],
      [[301,-32],[341,-32],[326,63],[279,63]],
      [[258,-32],[303,-32],[281,63],[234,62]],
      [[74,71],[136,70],[118,162],[53,162]],
      [[48,228],[114,227],[95,326],[27,325]],
    ],
    personalities: [
      ['saiyan-174-vegeta', [[302,70],[391,69],[383,166],[292,165]]],
      ['saiyan-159-goku', [[281,231],[378,232],[368,341],[269,339]]],
    ],
    faces: [
      ['trunks-194-gohan', [[111.3,365.8],[200.1,349.8],[219.5,497.0],[130.9,512.8]]],
      ['saiyan-183-raditz-lvl-1-ht', [[405.2,354.5],[508.0,376.3],[467.1,522.4],[373.9,499.0]]],
      ['trunks-192-goku', [[204.2,352.0],[299.4,347.7],[290.4,494.5],[208.7,499.3]]],
      ['trunks-199-trunks-the-saiyan', [[303.5,348.5],[402.8,355.8],[374.0,505.0],[282.0,497.5]]],
    ],
  },
];

const magick = (...args) => execFileSync('magick', args, {stdio: 'inherit'});
const temp = mkdtempSync(join(tmpdir(), 'dbz-news-theme-'));
try {
  const cornerMask = join(temp, 'corners.png');
  magick('-size', '1060x1484', 'xc:black', '-fill', 'white', '-draw',
    'roundrectangle 17,17 1042,1466 39,39', cornerMask);
  for (const layout of layouts) {
    const original = join(here, 'original-' + layout.name + '.webp');
    if (createHash('sha256').update(readFileSync(original)).digest('hex') !== layout.originalHash) {
      throw new Error('Unexpected News illustration: ' + layout.name);
    }
    const shade = join(temp, 'light.png');
    magick('-size', layout.size, 'xc:white', '-channel', 'RGB', '-fx', layout.light, '+channel', shade);
    const clip = join(temp, 'screen.png');
    magick('-size', layout.size, layout.screen ? 'xc:black' : 'xc:white',
      ...(layout.screen ? ['-fill', 'white', '-draw', layout.screen] : []), clip);
    const tableLayers = [];
    for (const [i, corners] of (layout.backs || []).entries()) {
      const layer = join(temp, 'back-' + i + '.png');
      projectArtwork(cardBack, corners, cornerMask, layout.size, layer);
      tableLayers.push(layer);
    }
    for (const [id, corners] of layout.personalities || []) {
      const card = catalog.find(entry => entry.id === id);
      const layer = join(temp, id + '.png');
      projectArtwork(join(publicRoot, new URL(card.image, 'https://dragonballocg.com').pathname),
        corners, cornerMask, layout.size, layer);
      tableLayers.push(layer);
    }
    const faces = layout.faces.map(([id, corners]) => {
      const face = join(temp, id + '.png');
      projectCard(id, corners, cornerMask, layout.size, face);
      return face;
    });
    let canvas = original;
    const layers = [...tableLayers, ...faces];
    for (const [i, face] of layers.entries()) {
      const opacity = join(temp, 'alpha.png');
      magick(face, '-alpha', 'extract', clip, '-compose', 'Multiply', '-composite', opacity);
      for (const front of (layout.screen ? [] : layers.slice(i + 1))) {
        magick(opacity, '(', front, '-alpha', 'extract', '-morphology', 'Dilate', 'Disk:2', '-negate', ')',
          '-compose', 'Multiply', '-composite', opacity);
      }
      const lit = join(temp, 'lit.png');
      magick(face, '-alpha', 'off', shade, '-compose', 'Multiply', '-composite',
        opacity, '-compose', 'CopyOpacity', '-composite', 'PNG32:' + lit);
      const next = join(temp, 'canvas-' + i + '.png');
      magick(canvas, lit, '-compose', 'Over', '-composite', next);
      canvas = next;
    }
    magick(canvas, '-strip', '-define', 'webp:lossless=true', '-quality', '100',
      join(assets, layout.name + '.webp'));
  }
} finally {
  rmSync(temp, {recursive: true, force: true});
}

import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const release = JSON.parse(readFileSync(new URL('../release.json', import.meta.url)));
const sourceCorners = [[0,0], [1059,0], [1059,1483], [0,1483]];

export function projectCard(id, corners, cornerMask, canvasSize, output) {
  const card = release.cards.find(row => row.id === id);
  const image = card.exports.find(row => row.field === 'image');
  const path = join(root, image.after);
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== image.after_sha256) {
    throw new Error('Unexpected card artwork: ' + id);
  }
  projectArtwork(path, corners, cornerMask, canvasSize, output);
}

export function projectArtwork(path, corners, cornerMask, canvasSize, output) {
  const projection = corners.map((corner, i) => [...sourceCorners[i], ...corner].join(',')).join(' ');
  execFileSync('magick', [path, '-resize', '1060x1484!', cornerMask, '-compose', 'CopyOpacity', '-composite', '-filter', 'Lanczos',
    '-virtual-pixel', 'transparent', '-define', 'distort:viewport=' + canvasSize + '+0+0',
    '-distort', 'Perspective', projection, '+repage', 'PNG32:' + output], {stdio: 'inherit'});
}

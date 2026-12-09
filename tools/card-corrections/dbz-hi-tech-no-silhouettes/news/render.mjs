import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = fileURLToPath(new URL('./', import.meta.url));
const root = resolve(here, '../../../..');
const original = join(here, 'original-layout.webp');
const release = JSON.parse(readFileSync(join(here, '../release.json')));
const output = join(root, 'public/assets/news/build-your-next-deck-v3.webp');
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
if (digest(original) !== 'a199465c948c6c515adb4612f740391a8cc75b20df64d28c84f29b68c68ddefd') {
  throw new Error('Unexpected source for the four-card News layout');
}

// Corners on the existing 1672 × 941 banner, clockwise from the top left.
// Later entries sit in front of earlier cards.
const placements = [
  ['trunks-194-gohan', [[1.0,375.9], [344.0,303.6], [435.0,880.5], [85.6,930.9]]],
  ['saiyan-183-raditz-lvl-1-ht', [[1317.0,308.7], [1670.0,383.5], [1578.1,937.7], [1216.0,881.2]]],
  ['trunks-199-trunks-the-saiyan', [[873.1,232.3], [1323.3,287.3], [1227.0,923.1], [769.0,867.2]]],
  ['trunks-192-goku', [[344.3,273.2], [794.7,230.6], [882.9,874.3], [431.1,915.8]]],
];
const sourceCorners = [[0,0], [1059,0], [1059,1483], [0,1483]];
const temp = mkdtempSync(join(tmpdir(), 'dbz-news-'));
const magick = (...args) => execFileSync('magick', args, {stdio: 'inherit'});
try {
  const cornerMask = join(temp, 'corners.png');
  magick('-size', '1060x1484', 'xc:black', '-fill', 'white', '-draw',
    'roundrectangle 3,3 1056,1480 38,38', cornerMask);
  const faces = placements.map(([id, corners]) => {
    const card = release.cards.find(row => row.id === id);
    const image = card.exports.find(row => row.field === 'image');
    const path = join(root, image.after);
    if (digest(path) !== image.after_sha256) throw new Error('Unexpected card artwork: ' + id);
    const projection = corners.map((corner, i) => [...sourceCorners[i], ...corner].join(',')).join(' ');
    const face = join(temp, id + '.png');
    magick(path, cornerMask, '-compose', 'CopyOpacity', '-composite', '-filter', 'Lanczos',
      '-virtual-pixel', 'transparent', '-define', 'distort:viewport=1672x941+0+0',
      '-distort', 'Perspective', projection, '+repage', 'PNG32:' + face);
    return face;
  });

  // Retain the original rim light everywhere a foreground card overlaps another.
  const light = faces.map((face, i) => {
    const path = join(temp, 'rim-' + i + '.png');
    magick(face, '-alpha', 'extract', '-morphology', 'Dilate', 'Disk:5', '-blur', '0x2', path);
    return path;
  });
  let canvas = original;
  for (const [i, face] of faces.entries()) {
    let visibleFace = face;
    const inFront = light.slice(i + 1);
    if (inFront.length) {
      const alpha = join(temp, 'visible-' + i + '.png');
      magick(face, '-alpha', 'extract', '(', ...inFront, '-evaluate-sequence', 'max', '-negate', ')',
        '-compose', 'Multiply', '-composite', alpha);
      visibleFace = join(temp, 'masked-' + i + '.png');
      magick(face, alpha, '-compose', 'CopyOpacity', '-composite', 'PNG32:' + visibleFace);
    }
    const next = join(temp, 'canvas-' + i + '.png');
    magick(canvas, visibleFace, '-compose', 'Over', '-composite', next);
    canvas = next;
  }
  magick(canvas, '-strip', '-define', 'webp:lossless=true', '-quality', '100', output);
} finally {
  rmSync(temp, {recursive: true, force: true});
}

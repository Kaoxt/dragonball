import {beforeArtworkQC} from './pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {revisionReader} from './read-card-revision.js';
import {beforeKidBuuFile} from './pre-kid-buu-001-050.js';
import revisions from '../../tools/card-corrections/v3-fusion-emblem-20261204/integration-files.json' with {type:'json'};
import release from '../../tools/card-corrections/v3-fusion-emblem-20261204/release.json' with {type:'json'};

const root = fileURLToPath(new URL('../../', import.meta.url));
const images = new Map(release.cards.flatMap(card => card.exports.map(row => [row.path, row])));
export const beforeFusionEmblemFile = revisionReader(revisions, beforeKidBuuFile);

// Historical releases keep their original hashes. First verify the current file.
export function beforeFusionEmblemHash(file) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
  const hash = createHash('sha256').update(beforeArtworkQC(absolute)).digest('hex');
  const row = images.get(path.relative(root, absolute));
  if (!row) return hash;
  assert.equal(hash, row.after_sha256, row.path);
  return row.before_sha256;
}

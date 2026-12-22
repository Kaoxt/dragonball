import {beforeArtworkQC} from './pre-artwork-qc.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {revisionReader} from './read-card-revision.js';
import {beforeSetCoversSevenFile} from './pre-set-covers-seven.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-logo-size-20261205/integration-files.json' with {type:'json'};
import release from '../../tools/card-corrections/v3-kid-buu-logo-size-20261205/release.json' with {type:'json'};

export const beforeKidBuuLogoFile = revisionReader(revisions, beforeSetCoversSevenFile);
const outputs = release.cards.flatMap(card => card.exports);
const byFinalHash = new Map(outputs.map(row => [row.after_sha256, row]));

// Existing image audits retain their original byte hashes. Only map a fully
// verified current export; the independent pixel verifier proves reversibility.
export function beforeKidBuuLogoHash(bytes) {
  const digest = createHash('sha256').update(bytes).digest('hex');
  const row = byFinalHash.get(digest);
  if (!row) return digest;
  assert.equal(createHash('sha256').update(beforeArtworkQC(row.path)).digest('hex'), digest);
  return row.before_sha256;
}

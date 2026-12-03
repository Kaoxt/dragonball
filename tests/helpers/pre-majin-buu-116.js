// Restore exact runtime data from before Goku #116's approved publication.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {beforeSaiyanDeflection32File} from './pre-majin-buu-032.js';
import revisions from '../../tools/card-corrections/v3-majin-buu-116-20261203/integration-files.json' with {type:'json'};

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = new Map(revisions.map(row => [row.path, row]));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function beforeGoku116File(file) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
  const revision = files.get(path.relative(root, absolute));
  const current = beforeSaiyanDeflection32File(absolute);
  if (!revision) return current;
  assert.equal(hash(current), revision.after_sha256, revision.path);
  const before = gunzipSync(readFileSync(path.join(root, revision.before_file)));
  assert.equal(hash(before), revision.before_sha256, revision.before_file);
  return before;
}

function readArray(file) {
  const text = beforeGoku116File(path.join(root, file)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}
export const catalog = readArray('public/cards/catalog.js');
export const codeCardIds = readArray('public/decks/code-card-ids.js');

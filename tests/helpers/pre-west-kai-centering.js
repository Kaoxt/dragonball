// Validate the centered West Kai revision, then expose the exact prior inputs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {beforeFusionFile} from './pre-fusion-001-050.js';
import revisions from '../../tools/card-corrections/v3-world-games-156-centering-20261203/integration-files.json' with {type:'json'};

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = new Map(revisions.map(row => [row.path, row]));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function beforeWestKaiCenteringFile(file) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
  const revision = files.get(path.relative(root, absolute));
  const current = beforeFusionFile(absolute);
  if (!revision) return current;
  assert.equal(hash(current), revision.after_sha256, revision.path);
  const stored = readFileSync(path.join(root, revision.before_file));
  const before = revision.before_encoding === 'raw' ? stored : gunzipSync(stored);
  assert.equal(hash(before), revision.before_sha256, revision.before_file);
  return before;
}

function readArray(file) {
  const text = beforeWestKaiCenteringFile(path.join(root, file)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}
export const catalog = readArray('public/cards/catalog.js');
export const codeCardIds = readArray('public/decks/code-card-ids.js');

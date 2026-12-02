// Restore reviewed inputs for audits predating the combined Hi-Tech release.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {beforeGoku160FramingFile} from './pre-majin-buu-160-framing.js';
import revisions from '../../tools/card-corrections/v3-world-games-majin-buu-hi-tech/integration-files.json' with {type:'json'};

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = new Map(revisions.map(row => [row.path, row]));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function beforeCombinedHiTechFile(file) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
  const revision = files.get(path.relative(root, absolute));
  const current = beforeGoku160FramingFile(absolute);
  if (!revision) return current;
  assert.equal(hash(current), revision.after_sha256, revision.path);
  const before = gunzipSync(readFileSync(path.join(root, revision.before_file)));
  assert.equal(hash(before), revision.before_sha256, revision.before_file);
  return before;
}

function readArray(file) {
  const text = beforeCombinedHiTechFile(path.join(root, file)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

export const catalog = readArray('public/cards/catalog.js');
export const codeCardIds = readArray('public/decks/code-card-ids.js');


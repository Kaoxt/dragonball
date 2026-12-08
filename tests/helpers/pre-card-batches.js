import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const index = JSON.parse(readFileSync(new URL('../../tools/card-batches/index.json', import.meta.url)));
const histories = [...index].reverse().map(path => {
  assert.match(path, /^tools\/card-batches\/[a-z0-9]+(?:-[a-z0-9]+)*\/manifest\.json$/);
  return JSON.parse(readFileSync(resolve(root, path))).history;
});

// Existing artwork tests keep their exact historical catalog and deck-ID bytes.
// New packages are checked separately; application tests always use live data.
export function readBeforeCardBatches(file, encoding) {
  const absolute = file instanceof URL ? fileURLToPath(file) : resolve(file);
  const path = relative(root, absolute);
  let bytes = readFileSync(absolute);
  for (const rows of histories) {
    const h = rows.find(row => row.path === path);
    if (!h) continue;
    assert.equal(hash(bytes), h.after_sha256, path);
    assert.equal(h.before_encoding, 'raw');
    assert.match(h.before_file, /^tools\/card-batches\/[a-z0-9-]+\/before\/(?:catalog|code-card-ids)\.js$/);
    bytes = readFileSync(resolve(root, h.before_file));
    assert.equal(hash(bytes), h.before_sha256, h.before_file);
  }
  return encoding ? bytes.toString(encoding) : bytes;
}

const array = name => {
  const text = readBeforeCardBatches(new URL('../../' + name, import.meta.url), 'utf8');
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

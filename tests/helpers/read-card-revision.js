import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const catalogPaths = new Map(['public/cards/catalog.js', 'public/decks/code-card-ids.js']
  .map(relative => [path.join(root, relative), relative]));
const catalogReaders = new WeakMap();

// An older catalog usually needs only the verified hash of the intervening
// version. Read every archive on each lookup, and reuse a gzip verification
// only for the same compressed bytes and expected decoded hash.
function catalogReader(revisions, readCurrent) {
  const previous = catalogReaders.get(readCurrent) || (absolute => {
    const bytes = readCurrent(absolute);
    return {digest: hash(bytes), bytes: () => bytes};
  });
  const verified = new Map();
  return (absolute, relative) => {
    const current = previous(absolute, relative);
    const revision = revisions.get(relative);
    if (!revision) return current;
    assert.equal(current.digest, revision.after_sha256, relative);
    const stored = readFileSync(path.join(root, revision.before_file));
    if (revision.before_encoding === 'raw') {
      const digest = hash(stored);
      assert.equal(digest, revision.before_sha256, revision.before_file);
      return {digest, bytes: () => stored};
    }
    const compressed = hash(stored);
    const receipt = verified.get(relative);
    let decoded;
    if (!receipt || receipt.compressed !== compressed || receipt.digest !== revision.before_sha256) {
      decoded = gunzipSync(stored);
      const digest = hash(decoded);
      assert.equal(digest, revision.before_sha256, revision.before_file);
      verified.set(relative, {compressed, digest});
    }
    return {digest: revision.before_sha256, bytes: () => decoded ?? gunzipSync(stored)};
  };
}

// Parallel tests run in separate processes. Share immutable reads only during one
// synchronous historical lookup, then release every Buffer before the next file.
let lookup;
export function withRevisionSnapshot(read) {
  if (lookup) return read();
  lookup = new Map();
  try { return read(); }
  finally { lookup = undefined; }
}

export function revisionReader(revisions, readCurrent = readFileSync) {
  const files = new Map(revisions.map(row => [row.path, row]));
  const readCatalog = catalogReader(files, readCurrent);
  function read(absolute) {
    const relative = catalogPaths.get(absolute);
    if (relative) return readCatalog(absolute, relative).bytes();
    const current = readCurrent(absolute);
    const revision = files.get(path.relative(root, absolute));
    if (!revision) return current;
    assert.equal(hash(current), revision.after_sha256, revision.path);
    const stored = readFileSync(path.join(root, revision.before_file));
    const before = revision.before_encoding === 'raw' ? stored : gunzipSync(stored);
    assert.equal(hash(before), revision.before_sha256, revision.before_file);
    return before;
  }
  const reader = file => {
    const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
    if (!lookup) return read(absolute);
    const prior = lookup.get(files);
    if (prior?.absolute === absolute) return prior.bytes;
    const bytes = read(absolute);
    lookup.set(files, {absolute, bytes});
    return bytes;
  };
  catalogReaders.set(reader, readCatalog);
  return reader;
}

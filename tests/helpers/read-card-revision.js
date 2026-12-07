import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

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
  function read(absolute) {
    const current = readCurrent(absolute);
    const revision = files.get(path.relative(root, absolute));
    if (!revision) return current;
    assert.equal(hash(current), revision.after_sha256, revision.path);
    const stored = readFileSync(path.join(root, revision.before_file));
    const before = revision.before_encoding === 'raw' ? stored : gunzipSync(stored);
    assert.equal(hash(before), revision.before_sha256, revision.before_file);
    return before;
  }
  return file => {
    const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
    if (!lookup) return read(absolute);
    const prior = lookup.get(files);
    if (prior?.absolute === absolute) return prior.bytes;
    const bytes = read(absolute);
    lookup.set(files, {absolute, bytes});
    return bytes;
  };
}

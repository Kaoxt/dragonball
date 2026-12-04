import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function revisionReader(revisions, readCurrent = readFileSync) {
  const files = new Map(revisions.map(row => [row.path, row]));
  return file => {
    const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
    const current = readCurrent(absolute);
    const revision = files.get(path.relative(root, absolute));
    if (!revision) return current;
    assert.equal(hash(current), revision.after_sha256, revision.path);
    const stored = readFileSync(path.join(root, revision.before_file));
    const before = revision.before_encoding === 'raw' ? stored : gunzipSync(stored);
    assert.equal(hash(before), revision.before_sha256, revision.before_file);
    return before;
  };
}

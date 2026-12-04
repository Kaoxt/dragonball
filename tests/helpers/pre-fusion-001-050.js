import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import firstRelease from '../../tools/card-corrections/v3-fusion-001-050/integration-files.json' with {type:'json'};
import secondRelease from '../../tools/card-corrections/v3-fusion-051-100/integration-files.json' with {type:'json'};

import {beforeWestKaiFramingFile} from './pre-west-kai-framing.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function revisionReader(revisions, readCurrent) {
  const files = new Map(revisions.map(row => [row.path, row]));
  return file => {
    const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(file);
    const current = readCurrent(absolute);
    const revision = files.get(path.relative(root, absolute));
    if (!revision) return current;
    assert.equal(hash(current), revision.after_sha256, revision.path);
    const before = gunzipSync(readFileSync(path.resolve(root, revision.before_file)));
    assert.equal(hash(before), revision.before_sha256, revision.before_file);
    return before;
  };
}

export const beforeSecondFusionRelease = revisionReader(secondRelease, beforeWestKaiFramingFile);
export const beforeFusionFile = revisionReader(firstRelease, beforeSecondFusionRelease);

export function previousArray(file, readRevision) {
  const text = readRevision(path.join(root, file)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

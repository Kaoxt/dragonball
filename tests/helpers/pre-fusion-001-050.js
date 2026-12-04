import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {revisionReader} from './read-card-revision.js';
import firstRelease from '../../tools/card-corrections/v3-fusion-001-050/integration-files.json' with {type:'json'};
import secondRelease from '../../tools/card-corrections/v3-fusion-051-100/integration-files.json' with {type:'json'};

import {beforeWestKaiFramingFile} from './pre-west-kai-framing.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

export const beforeSecondFusionRelease = revisionReader(secondRelease, beforeWestKaiFramingFile);
export const beforeFusionFile = revisionReader(firstRelease, beforeSecondFusionRelease);

export function previousArray(file, readRevision) {
  const text = readRevision(path.join(root, file)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

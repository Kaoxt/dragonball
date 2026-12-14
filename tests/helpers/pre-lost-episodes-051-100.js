import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-051-100/integration-files.json' with {type:'json'};

import {beforeThirdBatch} from './pre-lost-episodes-101-150.js';

export const beforeSecondBatch = revisionReader(history, beforeThirdBatch);

export function previousArray(path) {
  const source = beforeSecondBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

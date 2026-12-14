import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-101-150/integration-files.json' with {type:'json'};

import {beforeTrunks} from './pre-lost-episodes-trunks.js';

export const beforeThirdBatch = revisionReader(history, beforeTrunks);

export function previousArray(path) {
  const source = beforeThirdBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

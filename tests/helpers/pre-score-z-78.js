import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-z-78/integration-files.json' with {type:'json'};

import {beforeZ50R04} from './pre-score-z-50-r04.js';

export const beforeZ78 = revisionReader(history, beforeZ50R04);

export function previousArray(path) {
  const source = beforeZ78(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

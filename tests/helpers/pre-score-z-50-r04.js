import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-z-50-r04/integration-files.json' with {type:'json'};

import {beforeUnreleased7} from './pre-score-unreleased-7-r02.js';

export const beforeZ50R04 = revisionReader(history, beforeUnreleased7);

export function previousArray(path) {
  const source = beforeZ50R04(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

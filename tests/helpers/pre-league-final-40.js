import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-league-final-40/integration-files.json' with {type:'json'};

import {beforeStarburst} from './pre-gt-inline-starburst.js';

export const beforeLeague = revisionReader(history, beforeStarburst);

export function previousArray(path) {
  const source = beforeLeague(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

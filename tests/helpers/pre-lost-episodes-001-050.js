import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-001-050/integration-files.json' with {type:'json'};

import {beforeSecondBatch} from './pre-lost-episodes-051-100.js';

export const beforeLostEpisodes = revisionReader(history, beforeSecondBatch);

export function previousArray(path) {
  const source = beforeLostEpisodes(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-completion/integration-files.json' with {type:'json'};

import {beforeScore} from './pre-score-50-op37-gold.js';

export const beforeCompletion = revisionReader(history, beforeScore);
export function previousArray(path) {
  const source = beforeCompletion(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

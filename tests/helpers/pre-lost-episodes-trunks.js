import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-trunks-153-p5/integration-files.json' with {type:'json'};

import {beforeCompletion} from './pre-lost-episodes-completion.js';

export const beforeTrunks = revisionReader(history, beforeCompletion);
export function previousArray(path) {
  const source = beforeTrunks(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

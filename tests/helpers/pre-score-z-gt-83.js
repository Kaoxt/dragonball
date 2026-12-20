import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-z-gt-83/integration-files.json' with {type:'json'};

import {beforeOP60} from './pre-score-op60-r2.js';

export const beforeScoreGT = revisionReader(history, beforeOP60);

export function previousArray(path) {
  const source = beforeScoreGT(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

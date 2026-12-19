import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-z-gt-83/integration-files.json' with {type:'json'};

export const beforeScoreGT = revisionReader(history);

export function previousArray(path) {
  const source = beforeScoreGT(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-50-op37-gold/integration-files.json' with {type:'json'};

export const beforeScore = revisionReader(history);
export function previousArray(path) {
  const source = beforeScore(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

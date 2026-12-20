import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-op60-r2/integration-files.json' with {type:'json'};

export const beforeOP60 = revisionReader(history);

export function previousArray(path) {
  const source = beforeOP60(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-051-100/integration-files.json' with {type:'json'};

export const beforeSecondBatch = revisionReader(history);

export function previousArray(path) {
  const source = beforeSecondBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

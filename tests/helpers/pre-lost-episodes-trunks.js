import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-trunks-153-p5/integration-files.json' with {type:'json'};

export const beforeTrunks = revisionReader(history);
export function previousArray(path) {
  const source = beforeTrunks(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

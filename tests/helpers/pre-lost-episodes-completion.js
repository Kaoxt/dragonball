import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-completion/integration-files.json' with {type:'json'};

export const beforeCompletion = revisionReader(history);
export function previousArray(path) {
  const source = beforeCompletion(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

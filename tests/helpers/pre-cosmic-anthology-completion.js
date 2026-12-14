import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-cosmic-anthology-completion/integration-files.json' with {type:'json'};

export const beforeCosmic = revisionReader(history);
export function previousArray(path) {
  const source = beforeCosmic(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-score-unreleased-7-r02/integration-files.json' with {type:'json'};

export const beforeUnreleased7 = revisionReader(history);

export function previousArray(path) {
  const source = beforeUnreleased7(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

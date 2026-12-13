import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-lost-episodes-001-050/integration-files.json' with {type:'json'};

export const beforeLostEpisodes = revisionReader(history);

export function previousArray(path) {
  const source = beforeLostEpisodes(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

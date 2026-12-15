import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-league-final-40/integration-files.json' with {type:'json'};

export const beforeLeague = revisionReader(history);

export function previousArray(path) {
  const source = beforeLeague(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

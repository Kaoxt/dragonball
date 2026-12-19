import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/majin-buu-116-cel-shading/integration-files.json' with {type: 'json'};

import {beforeLeague} from './pre-league-final-40.js';

export const beforeGokuShading = revisionReader(history, beforeLeague);
export function previousCatalog() {
  const source = beforeGokuShading(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

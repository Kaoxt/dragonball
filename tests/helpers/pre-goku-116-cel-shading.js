import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/majin-buu-116-cel-shading/integration-files.json' with {type: 'json'};

export const beforeGokuShading = revisionReader(history);
export function previousCatalog() {
  const source = beforeGokuShading(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

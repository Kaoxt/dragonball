import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/gt-inline-starburst/integration-files.json' with {type:'json'};

export const beforeStarburst = revisionReader(history);

export function previousCatalog() {
  const source = beforeStarburst(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/solid-starbursts-161/integration-files.json' with {type:'json'};

export const beforeSolid = revisionReader(history);
export function previousCatalog() {
  const source = beforeSolid('public/cards/catalog.js').toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

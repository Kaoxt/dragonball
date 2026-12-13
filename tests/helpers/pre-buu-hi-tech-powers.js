import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/buu-hi-tech-powers/integration-files.json' with {type: 'json'};

import {beforeBuuOpenPortraits} from './pre-buu-open-portraits.js';

export const beforeBuuHiTechPowers = revisionReader(history, beforeBuuOpenPortraits);
export function previousCatalog() {
  const source = beforeBuuHiTechPowers(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

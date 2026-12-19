import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/gt-inline-starburst/integration-files.json' with {type:'json'};

import {beforeScoreGT} from './pre-score-z-gt-83.js';

export const beforeStarburst = revisionReader(history, beforeScoreGT);

export function previousCatalog() {
  const source = beforeStarburst(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

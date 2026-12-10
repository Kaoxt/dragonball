import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-shadow-dragon-051-100/integration-files.json' with {type: 'json'};

import {beforeShadowDragonThirdBatch} from './pre-shadow-dragon-101-150.js';

export const beforeShadowDragonSecondBatch = revisionReader(history, beforeShadowDragonThirdBatch);

export function previousArray(path) {
  const source = beforeShadowDragonSecondBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-shadow-dragon-001-050/integration-files.json' with {type: 'json'};

import {beforeShadowDragonSecondBatch} from './pre-shadow-dragon-051-100.js';

export const beforeShadowDragon = revisionReader(history, beforeShadowDragonSecondBatch);

export function previousArray(path) {
  const source = beforeShadowDragon(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

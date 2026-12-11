import {revisionReader} from './read-card-revision.js';
import {beforeShadowDragonFifthBatch} from './pre-shadow-dragon-201-250.js';
import history from '../../tools/card-corrections/v3-shadow-dragon-151-200/integration-files.json' with {type: 'json'};

export const beforeShadowDragonFourthBatch = revisionReader(history, beforeShadowDragonFifthBatch);

export function previousArray(path) {
  const source = beforeShadowDragonFourthBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

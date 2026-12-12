import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/shadow-dragon-complete-emblem/integration-files.json' with {type: 'json'};

import {beforePortraitGatefold} from './pre-portrait-gatefold.js';

export const beforeShadowDragonEmblem = revisionReader(history, beforePortraitGatefold);

export function previousArray(path) {
  const source = beforeShadowDragonEmblem(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

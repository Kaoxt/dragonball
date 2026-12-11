import {revisionReader} from './read-card-revision.js';
import {beforeShadowDragonEmblem} from './pre-shadow-dragon-complete-emblem.js';
import history from '../../tools/card-corrections/gt-hi-tech-artwork-61/integration-files.json' with {type: 'json'};

export const beforeGtHiTechArtwork = revisionReader(history, beforeShadowDragonEmblem);

export function previousArray(path) {
  const source = beforeGtHiTechArtwork(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

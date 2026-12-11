import {revisionReader} from './read-card-revision.js';
import {beforeGtHiTechArtwork} from './pre-gt-hi-tech-artwork-61.js';
import history from '../../tools/card-corrections/v3-shadow-dragon-201-250/integration-files.json' with {type: 'json'};

export const beforeShadowDragonFifthBatch = revisionReader(history, beforeGtHiTechArtwork);

export function previousArray(path) {
  const source = beforeShadowDragonFifthBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

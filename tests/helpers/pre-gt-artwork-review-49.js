import {revisionReader} from './read-card-revision.js';
import {beforeShadowDragonFourthBatch} from './pre-shadow-dragon-151-200.js';
import history from '../../tools/card-corrections/gt-artwork-review-49/integration-files.json' with {type: 'json'};

export const beforeGtArtworkReview = revisionReader(history, beforeShadowDragonFourthBatch);

export function previousArray(path) {
  const source = beforeGtArtworkReview(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

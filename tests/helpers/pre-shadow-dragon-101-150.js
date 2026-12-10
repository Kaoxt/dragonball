import {revisionReader} from './read-card-revision.js';
import {beforeGtArtworkReview} from './pre-gt-artwork-review-49.js';
import history from '../../tools/card-corrections/v3-shadow-dragon-101-150/integration-files.json' with {type: 'json'};

export const beforeShadowDragonThirdBatch = revisionReader(history, beforeGtArtworkReview);

export function previousArray(path) {
  const source = beforeShadowDragonThirdBatch(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');

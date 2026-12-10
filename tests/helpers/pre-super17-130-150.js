import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-super17-130-150-print-review/integration-files.json' with {type: 'json'};

import {beforeShadowDragon} from './pre-shadow-dragon-001-050.js';

export const beforeSuper17FinalReview = revisionReader(history, beforeShadowDragon);
const source = beforeSuper17FinalReview(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

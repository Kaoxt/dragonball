import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-super17-080-129-print-review/integration-files.json' with {type: 'json'};

import {beforeSuper17FinalReview} from './pre-super17-130-150.js';

export const beforeSuper17NextReview = revisionReader(history, beforeSuper17FinalReview);
const source = beforeSuper17NextReview(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

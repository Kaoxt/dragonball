import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-super17-030-079-print-review/integration-files.json' with {type:'json'};

import {beforeSuper17NextReview} from './pre-super17-080-129.js';

export const beforeSuper17Review = revisionReader(history, beforeSuper17NextReview);
const source = beforeSuper17Review(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']')+1));

import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-super17-130-150-print-review/integration-files.json' with {type: 'json'};

export const beforeSuper17FinalReview = revisionReader(history);
const source = beforeSuper17FinalReview(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

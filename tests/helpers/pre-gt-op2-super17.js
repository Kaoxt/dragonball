import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-op2-super17-print-review/integration-files.json' with {type: 'json'};

export const beforeGTReview = revisionReader(history);
const source = beforeGTReview(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

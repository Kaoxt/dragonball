import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/dbz-hi-tech-no-silhouettes/integration-files.json' with {type: 'json'};

import {beforeGTReview} from './pre-gt-op2-super17.js';

export const beforeDBZHiTech = revisionReader(history, beforeGTReview);
const source = beforeDBZHiTech(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

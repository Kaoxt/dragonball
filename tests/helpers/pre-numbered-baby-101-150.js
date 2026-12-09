import {beforeNumberedBaby151200} from './pre-numbered-baby-151-200.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-baby-101-150-reviewed/integration-files.json' with {type:'json'};
export const beforeNumberedBaby101150 = revisionReader(history, beforeNumberedBaby151200);
const source = beforeNumberedBaby101150(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

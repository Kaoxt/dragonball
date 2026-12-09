import {beforeNumberedBaby201250} from './pre-numbered-baby-201-250.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-baby-151-200-reviewed/integration-files.json' with {type:'json'};
export const beforeNumberedBaby151200 = revisionReader(history, beforeNumberedBaby201250);
const source = beforeNumberedBaby151200(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

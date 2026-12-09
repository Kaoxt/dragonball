import {beforeNumberedBaby251300} from './pre-numbered-baby-251-300.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-baby-201-250-reviewed/integration-files.json' with {type:'json'};
export const beforeNumberedBaby201250 = revisionReader(history, beforeNumberedBaby251300);
const source = beforeNumberedBaby201250(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

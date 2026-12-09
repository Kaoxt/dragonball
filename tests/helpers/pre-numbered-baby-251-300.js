import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-baby-251-300-reviewed/integration-files.json' with {type:'json'};
export const beforeNumberedBaby251300 = revisionReader(history);
const source = beforeNumberedBaby251300(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

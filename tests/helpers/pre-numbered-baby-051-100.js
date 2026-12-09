import {beforeNumberedBaby101150} from './pre-numbered-baby-101-150.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-numbered-051-100/integration-files.json' with {type:'json'};
export const beforeNumberedBaby051100 = revisionReader(history, beforeNumberedBaby101150);
const source = beforeNumberedBaby051100(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

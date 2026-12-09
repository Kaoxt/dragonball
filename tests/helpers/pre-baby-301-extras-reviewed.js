import {beforeDBZHiTech} from './pre-dbz-hi-tech-backgrounds.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-baby-301-extras-reviewed/integration-files.json' with {type:'json'};
export const beforeBaby301Extras = revisionReader(history, beforeDBZHiTech);
const source = beforeBaby301Extras(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

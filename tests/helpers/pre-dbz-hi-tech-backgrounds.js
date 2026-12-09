import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/dbz-hi-tech-no-silhouettes/integration-files.json' with {type: 'json'};

export const beforeDBZHiTech = revisionReader(history);
const source = beforeDBZHiTech(new URL('../../public/cards/catalog.js', import.meta.url)).toString('utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

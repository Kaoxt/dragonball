import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/portrait-gatefold-20261212/integration-files.json' with {type: 'json'};

export const beforePortraitGatefold = revisionReader(history);
const source = beforePortraitGatefold(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

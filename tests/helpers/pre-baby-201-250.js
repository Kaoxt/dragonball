import {beforeBaby251301File} from './pre-baby-251-301.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-201-250/integration-files.json' with {type:'json'};
import androidsName from '../../tools/site-revisions/androids-saga-name-20261205/integration-files.json' with {type:'json'};

export const beforeAndroidsNameFile = revisionReader(androidsName, beforeBaby251301File);
export const beforeBaby201250File = revisionReader(revisions, beforeAndroidsNameFile);
const array = path => { const text=beforeBaby201250File(new URL('../../'+path, import.meta.url)).toString(); return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1)); };
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

import {beforeBaby101150File} from './pre-baby-101-150.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-051-100/integration-files.json' with {type:'json'};

export const beforeBaby051100File = revisionReader(revisions, beforeBaby101150File);
const array = path => { const text=beforeBaby051100File(new URL('../../'+path, import.meta.url)).toString(); return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1)); };
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

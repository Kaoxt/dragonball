import {beforeBaby151200File} from './pre-baby-151-200.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-101-150/integration-files.json' with {type:'json'};

export const beforeBaby101150File = revisionReader(revisions, beforeBaby151200File);
const array = path => { const text=beforeBaby101150File(new URL('../../'+path, import.meta.url)).toString(); return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1)); };
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

import {beforeBaby201250File} from './pre-baby-201-250.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-151-200/integration-files.json' with {type:'json'};
import banner from '../../tools/site-revisions/baby-saga-banner-20261205/integration-files.json' with {type:'json'};

export const beforeBaby151200File = revisionReader(revisions, revisionReader(banner, beforeBaby201250File));
const array = path => { const text=beforeBaby151200File(new URL('../../'+path, import.meta.url)).toString(); return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1)); };
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

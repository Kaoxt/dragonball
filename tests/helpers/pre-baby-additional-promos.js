import {beforeSuper17001050File} from './pre-super-17-001-050.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-additional-promos/integration-files.json' with {type:'json'};
export const beforeBabyAdditionalFile = revisionReader(revisions, beforeSuper17001050File);
const array = path => {const text=beforeBabyAdditionalFile(new URL('../../'+path,import.meta.url)).toString();return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));};
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

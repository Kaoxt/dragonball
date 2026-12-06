import {beforeBabyAdditionalFile} from './pre-baby-additional-promos.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-playable-extras/integration-files.json' with {type:'json'};
export const beforeBabyExtrasFile = revisionReader(revisions, beforeBabyAdditionalFile);
const array = path => {const text=beforeBabyExtrasFile(new URL('../../'+path,import.meta.url)).toString();return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));};
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

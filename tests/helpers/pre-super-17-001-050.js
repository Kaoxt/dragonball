import {beforeSuper17051100File} from './pre-super-17-051-100.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-super-17-001-050/integration-files.json' with {type:'json'};
import directory from '../../tools/site-revisions/super-17-directory-20261206/integration-files.json' with {type:'json'};
export const beforeSuper17001050File = revisionReader(revisions, revisionReader(directory, beforeSuper17051100File));
const array = path => {const text=beforeSuper17001050File(new URL('../../'+path,import.meta.url)).toString();return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));};
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

import {beforeSuper17FooterFile} from './pre-super-17-footer.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-super-17-051-100/integration-files.json' with {type:'json'};
import banner from '../../tools/site-revisions/super-17-banner-20261206/integration-files.json' with {type:'json'};
export const beforeSuper17051100File = revisionReader(revisions, revisionReader(banner, beforeSuper17FooterFile));
const array = path => {const text=beforeSuper17051100File(new URL('../../'+path,import.meta.url)).toString();return JSON.parse(text.slice(text.indexOf('['),text.lastIndexOf(']')+1));};
export const catalog = array('public/cards/catalog.js');
export const codeCardIds = array('public/decks/code-card-ids.js');

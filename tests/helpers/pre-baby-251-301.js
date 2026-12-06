import {beforeBabyExtrasFile} from './pre-baby-playable-extras.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-baby-251-301/integration-files.json' with {type: 'json'};

export const beforeBaby251301File = revisionReader(revisions, beforeBabyExtrasFile);

function previousArray(path) {
  const text = beforeBaby251301File(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

export const catalog = previousArray('public/cards/catalog.js');
export const codeCardIds = previousArray('public/decks/code-card-ids.js');

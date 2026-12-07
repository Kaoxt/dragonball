import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-super-17-footer-20261206/integration-files.json' with {type:'json'};

import {beforeHiTechPoses} from './pre-gt-hi-tech-poses.js';

export const beforeSuper17FooterFile = revisionReader(revisions, beforeHiTechPoses);
export function readPrevious(path, encoding) {
  const bytes = beforeSuper17FooterFile(path);
  return encoding ? bytes.toString(encoding) : bytes;
}

function previousArray(path) {
  const source = readPrevious(new URL('../../' + path, import.meta.url), 'utf8');
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}
export const catalog = previousArray('public/cards/catalog.js');
export const codeCardIds = previousArray('public/decks/code-card-ids.js');

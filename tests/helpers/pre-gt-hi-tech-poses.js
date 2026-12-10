import {revisionReader} from './read-card-revision.js';
import changes from '../../tools/card-corrections/v3-gt-hi-tech-poses-20261207/integration-files.json' with {type:'json'};

import {beforeGTPublishedArtwork} from './pre-gt-published-art.js';

export const beforeHiTechPoses = revisionReader(changes, beforeGTPublishedArtwork);

export function readPriorFile(file, encoding) {
  const bytes = beforeHiTechPoses(file);
  return encoding ? bytes.toString(encoding) : bytes;
}

export function publishedArray(path) {
  const source = readPriorFile(new URL('../../' + path, import.meta.url), 'utf8');
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}
export const catalog = publishedArray('public/cards/catalog.js');

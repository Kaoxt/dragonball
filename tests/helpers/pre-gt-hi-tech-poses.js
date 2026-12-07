import {fileURLToPath} from 'node:url';
import {revisionReader} from './read-card-revision.js';
import changes from '../../tools/card-corrections/v3-gt-hi-tech-poses-20261207/integration-files.json' with {type:'json'};

import {beforeGTPublishedArtwork} from './pre-gt-published-art.js';

export const beforeHiTechPoses = revisionReader(changes, beforeGTPublishedArtwork);

export function readPriorFile(file, encoding) {
  const bytes = beforeHiTechPoses(file);
  return encoding ? bytes.toString(encoding) : bytes;
}

const catalogURL = new URL('../../public/cards/catalog.js', import.meta.url);
const text = readPriorFile(fileURLToPath(catalogURL), 'utf8');
export const catalog = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));

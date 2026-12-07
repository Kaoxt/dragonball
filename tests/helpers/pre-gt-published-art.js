import {revisionReader} from './read-card-revision.js';
import changes from '../../tools/card-corrections/v3-gt-published-art/integration-files.json' with {type:'json'};

export const beforeGTPublishedArtwork = revisionReader(changes);

export function readPriorFile(file, encoding) {
  const bytes = beforeGTPublishedArtwork(file);
  return encoding ? bytes.toString(encoding) : bytes;
}

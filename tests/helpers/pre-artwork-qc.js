import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/artwork-qc/integration-files.json' with {type:'json'};
// The sparse audit includes tests, but loads only card snapshots from tools.
import avatars from './deck-avatar-revisions.json' with {type:'json'};

// Verify the current hash before exposing the original pre-QC snapshot.
export const beforeArtworkQC = revisionReader(history, revisionReader(avatars));
export function preQCCatalog() {
  const source = beforeArtworkQC('public/cards/catalog.js').toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

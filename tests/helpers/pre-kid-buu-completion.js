import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-completion/integration-files.json' with {type:'json'};

export const beforeKidBuuCompletionFile = revisionReader(revisions);

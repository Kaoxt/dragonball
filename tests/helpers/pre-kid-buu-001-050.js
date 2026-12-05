import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-001-050/integration-files.json' with {type:'json'};

export const beforeKidBuuFile = revisionReader(revisions);

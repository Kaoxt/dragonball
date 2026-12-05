import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-059-title/integration-files.json' with {type:'json'};

export const beforeKidBuuTitleFile = revisionReader(revisions);

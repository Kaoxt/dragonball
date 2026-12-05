import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-completion/integration-files.json' with {type:'json'};

import {beforeKidBuuTitleFile} from './pre-kid-buu-059-title.js';

export const beforeKidBuuCompletionFile = revisionReader(revisions, beforeKidBuuTitleFile);

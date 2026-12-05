import {revisionReader} from './read-card-revision.js';
import {beforeSetDirectoryFile} from './pre-set-directory.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-01/integration-files.json' with {type:'json'};

export const beforePhysicalPromosFile = revisionReader(revisions, beforeSetDirectoryFile);

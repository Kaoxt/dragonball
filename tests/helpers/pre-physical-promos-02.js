import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-02/integration-files.json' with {type:'json'};

export const beforePhysicalPromos02File = revisionReader(revisions);

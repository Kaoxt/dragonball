import {beforePhysicalPromos04File} from './pre-physical-promos-04.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-03/integration-files.json' with {type:'json'};

export const beforePhysicalPromos03File = revisionReader(revisions, beforePhysicalPromos04File);

import {beforeBaby001050File} from './pre-baby-001-050.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-05/integration-files.json' with {type:'json'};

export const beforePhysicalPromos05File = revisionReader(revisions, beforeBaby001050File);

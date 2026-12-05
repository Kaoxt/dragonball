import {beforePhysicalPromos03File} from './pre-physical-promos-03.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-02/integration-files.json' with {type:'json'};
import setSeries from '../../tools/site-revisions/set-series-20261205/integration-files.json' with {type:'json'};

export const beforePhysicalPromos02File = revisionReader(revisions, revisionReader(setSeries, beforePhysicalPromos03File));

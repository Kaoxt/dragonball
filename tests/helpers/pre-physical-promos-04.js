import {beforePhysicalPromos05File} from './pre-physical-promos-05.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-physical-promos-04/integration-files.json' with {type:'json'};
import gtCovers from '../../tools/site-revisions/gt-set-covers-20261205/integration-files.json' with {type:'json'};

export const beforePhysicalPromos04File = revisionReader(revisions, revisionReader(gtCovers, beforePhysicalPromos05File));

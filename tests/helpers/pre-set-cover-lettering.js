import {beforePhysicalPromos02File} from './pre-physical-promos-02.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/site-revisions/set-cover-booster-lettering-20261205/integration-files.json' with {type:'json'};
import completedCovers from '../../tools/site-revisions/set-covers-complete-20261205/integration-files.json' with {type:'json'};

export const beforeSetCoverLetteringFile = revisionReader(revisions, revisionReader(completedCovers, beforePhysicalPromos02File));

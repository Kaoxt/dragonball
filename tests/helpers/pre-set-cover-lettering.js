import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/site-revisions/set-cover-booster-lettering-20261205/integration-files.json' with {type:'json'};

export const beforeSetCoverLetteringFile = revisionReader(revisions);

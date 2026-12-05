import {beforeKidBuuLogoFile} from './pre-kid-buu-logo.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/site-revisions/kid-buu-banner-20261205/integration-files.json' with {type:'json'};

// Restore the exact pre-banner UI for immutable artwork release audits.
export const beforeKidBuuBannerFile = revisionReader(revisions, beforeKidBuuLogoFile);

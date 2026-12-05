import {beforeKidBuuLogoFile} from './pre-kid-buu-logo.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/site-revisions/cards-set-directory-20261205/integration-files.json' with {type:'json'};

// UI navigation can evolve without rewriting artwork release evidence.
export const beforeSetDirectoryFile = revisionReader(revisions, beforeKidBuuLogoFile);

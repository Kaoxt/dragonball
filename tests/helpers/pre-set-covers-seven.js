import {revisionReader} from './read-card-revision.js';
import {beforeSetCoverLetteringFile} from './pre-set-cover-lettering.js';
import revisions from '../../tools/site-revisions/set-covers-seven-20261205/integration-files.json' with {type:'json'};

// Preserve the exact UI reviewed by earlier artwork releases.
export const beforeSetCoversSevenFile = revisionReader(revisions, beforeSetCoverLetteringFile);

import {revisionReader} from './read-card-revision.js';
import {beforeDBZPersonalityMetadataFile} from './pre-dbz-personality-metadata.js';
import revisions from '../../tools/card-corrections/v3-baby-001-050/integration-files.json' with {type:'json'};
import directory from '../../tools/site-revisions/gt-baby-directory-20261205/integration-files.json' with {type:'json'};

export const beforeBaby001050File = revisionReader(revisions, revisionReader(directory, beforeDBZPersonalityMetadataFile));

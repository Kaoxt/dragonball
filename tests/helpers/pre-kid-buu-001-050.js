import {revisionReader} from './read-card-revision.js';
import {beforeCellEyesAndStarsFile} from './pre-cell-eyes-dragon-balls.js';
import revisions from '../../tools/card-corrections/v3-kid-buu-001-050/integration-files.json' with {type:'json'};
import secondBatch from '../../tools/card-corrections/v3-kid-buu-051-100/integration-files.json' with {type:'json'};

export const beforeSecondKidBuuFile = revisionReader(secondBatch, beforeCellEyesAndStarsFile);
export const beforeKidBuuFile = revisionReader(revisions, beforeSecondKidBuuFile);

import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/v3-cell-eyes-dragon-balls-20261205/integration-files.json' with {type:'json'};

export const beforeCellEyesAndStarsFile = revisionReader(revisions);

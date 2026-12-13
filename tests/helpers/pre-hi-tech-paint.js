import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/z-hi-tech-paint-repair/integration-files.json' with {type:'json'};

export const beforeHiTechPaint = revisionReader(history);

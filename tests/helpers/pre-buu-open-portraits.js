import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/buu-open-portraits/integration-files.json' with {type: 'json'};

import {beforeHiTechPaint} from './pre-hi-tech-paint.js';

export const beforeBuuOpenPortraits = revisionReader(history, beforeHiTechPaint);

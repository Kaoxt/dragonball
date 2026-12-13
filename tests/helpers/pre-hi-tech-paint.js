import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/z-hi-tech-paint-repair/integration-files.json' with {type:'json'};

import {beforeLostEpisodes} from './pre-lost-episodes-001-050.js';

export const beforeHiTechPaint = revisionReader(history, beforeLostEpisodes);

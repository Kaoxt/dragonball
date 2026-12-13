import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/buu-open-portraits/integration-files.json' with {type: 'json'};

export const beforeBuuOpenPortraits = revisionReader(history);

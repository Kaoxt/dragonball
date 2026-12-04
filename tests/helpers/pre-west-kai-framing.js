import {revisionReader} from './read-card-revision.js';
import {beforeFusionEmblemFile} from './pre-fusion-emblem.js';
import completion from '../../tools/card-corrections/v3-fusion-completion/integration-files.json' with {type:'json'};
import revisions from '../../tools/card-corrections/v3-world-games-156-framing-20261204/integration-files.json' with {type:'json'};

export const beforeFusionCompletionFile = revisionReader(completion, beforeFusionEmblemFile);
export const beforeWestKaiFramingFile = revisionReader(revisions, beforeFusionCompletionFile);

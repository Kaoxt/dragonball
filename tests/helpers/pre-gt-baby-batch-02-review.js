import {revisionReader} from './read-card-revision.js';
import {readBeforeCardBatches} from './pre-card-batches.js';
import instructions from '../../tools/deployment/card-batch-instructions-history.json' with {type:'json'};
import history from '../../tools/card-corrections/v3-gt-baby-batch-02-review/integration-files.json' with {type:'json'};

const beforeBatchInstructions = revisionReader(instructions, readBeforeCardBatches);
export const beforeGTBabyBatch02 = revisionReader(history, beforeBatchInstructions);
export function readBeforeGTBabyBatch02(file, encoding) {
  const bytes = beforeGTBabyBatch02(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforeGTBabyBatch02(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

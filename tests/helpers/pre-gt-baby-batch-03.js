import {beforeGTBabyFinalThree} from './pre-gt-baby-final-three.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-batch-03/integration-files.json' with {type:'json'};

export const beforeGTBabyBatch03 = revisionReader(history, beforeGTBabyFinalThree);
export function readBeforeGTBabyBatch03(file, encoding) {
  const bytes = beforeGTBabyBatch03(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforeGTBabyBatch03(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

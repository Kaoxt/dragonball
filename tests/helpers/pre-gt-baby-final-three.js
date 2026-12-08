import {beforeGTBabyBatch04} from './pre-gt-baby-batch-04.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-final-three/integration-files.json' with {type:'json'};

export const beforeGTBabyFinalThree = revisionReader(history, beforeGTBabyBatch04);
export function readBeforeGTBabyFinalThree(file, encoding) {
  const bytes = beforeGTBabyFinalThree(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforeGTBabyFinalThree(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

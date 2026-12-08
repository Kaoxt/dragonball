import {beforeNumberedBaby} from './pre-numbered-baby.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-batch-04/integration-files.json' with {type:'json'};

export const beforeGTBabyBatch04 = revisionReader(history, beforeNumberedBaby);
export function readBeforeGTBabyBatch04(file, encoding) {
  const bytes = beforeGTBabyBatch04(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforeGTBabyBatch04(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

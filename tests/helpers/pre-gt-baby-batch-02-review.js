import {beforeGTBabyBatch03} from './pre-gt-baby-batch-03.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-batch-02-review/integration-files.json' with {type:'json'};

export const beforeGTBabyBatch02 = revisionReader(history, beforeGTBabyBatch03);
export function readBeforeGTBabyBatch02(file, encoding) {
  const bytes = beforeGTBabyBatch02(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforeGTBabyBatch02(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

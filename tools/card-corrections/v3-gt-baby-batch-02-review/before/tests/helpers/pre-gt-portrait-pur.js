import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-portrait-pur/integration-files.json' with {type:'json'};

export const beforeGTPortraitPUR = revisionReader(history);
export function readBeforePortraitPUR(file, encoding) {
  const bytes = beforeGTPortraitPUR(file);
  return encoding ? bytes.toString(encoding) : bytes;
}
const source = readBeforePortraitPUR(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

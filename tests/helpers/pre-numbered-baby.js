import {beforeNumberedBaby051100} from './pre-numbered-baby-051-100.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-baby-numbered-001-050/integration-files.json' with {type:'json'};

export const beforeNumberedBaby = revisionReader(history, beforeNumberedBaby051100);

export function readBeforeNumberedBaby(file, encoding) {
  const data = beforeNumberedBaby(file);
  return encoding ? data.toString(encoding) : data;
}

const source = readBeforeNumberedBaby(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

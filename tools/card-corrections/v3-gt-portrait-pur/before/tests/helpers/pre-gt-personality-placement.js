import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-gt-personality-placement/integration-files.json' with {type:'json'};

export const beforeGTPersonalityPlacement = revisionReader(history);

export function readBeforePlacement(file, encoding) {
  const bytes = beforeGTPersonalityPlacement(file);
  return encoding ? bytes.toString(encoding) : bytes;
}

const source = readBeforePlacement(new URL('../../public/cards/catalog.js', import.meta.url), 'utf8');
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

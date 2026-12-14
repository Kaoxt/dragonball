import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/v3-cosmic-anthology-completion/integration-files.json' with {type:'json'};

import computer from '../../tools/site-revisions/arena-computer-20261214/integration-files.json' with {type:'json'};
import advancement from '../../tools/site-revisions/deck-advancement-20261214/integration-files.json' with {type:'json'};

import {beforeGokuShading} from './pre-goku-116-cel-shading.js';

const beforeComputer = revisionReader(computer, beforeGokuShading);
export const beforeCosmic = revisionReader(history, beforeComputer);
export const beforeAdvancement = revisionReader(advancement, beforeCosmic);

export function previousArray(path) {
  const source = beforeCosmic(new URL('../../' + path, import.meta.url)).toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

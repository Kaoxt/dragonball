import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/portrait-gatefold-20261212/integration-files.json' with {type: 'json'};
import pairedDecks from '../../tools/site-revisions/buu-gatefold-powers-20261212/integration-files.json' with {type: 'json'};
import {beforeBuuHiTechPowers} from './pre-buu-hi-tech-powers.js';

const beforePairedDecks = revisionReader(pairedDecks, beforeBuuHiTechPowers);
export const beforePortraitGatefold = revisionReader(history, beforePairedDecks);
const source = beforePortraitGatefold(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

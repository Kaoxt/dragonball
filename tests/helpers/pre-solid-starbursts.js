import {beforeArtworkQC} from './pre-artwork-qc.js';
import {revisionReader} from './read-card-revision.js';
import history from '../../tools/card-corrections/solid-starbursts-161/integration-files.json' with {type:'json'};

import boosterHeaders from '../../tools/site-revisions/booster-headers-20261221/integration-files.json' with {type:'json'};

export const beforeSolid = revisionReader(history, revisionReader(boosterHeaders, beforeArtworkQC));
export function previousCatalog() {
  const source = beforeSolid('public/cards/catalog.js').toString();
  return JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));
}

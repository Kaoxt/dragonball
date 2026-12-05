import {beforeBaby051100File} from './pre-baby-051-100.js';
import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/dbz-personality-metadata-2026-12-05/integration-files.json' with {type:'json'};

export const beforeDBZPersonalityMetadataFile = revisionReader(revisions, beforeBaby051100File);

const source = beforeDBZPersonalityMetadataFile(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

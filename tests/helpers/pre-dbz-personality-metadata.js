import {revisionReader} from './read-card-revision.js';
import revisions from '../../tools/card-corrections/dbz-personality-metadata-2026-12-05/integration-files.json' with {type:'json'};

export const beforeDBZPersonalityMetadataFile = revisionReader(revisions);

const source = beforeDBZPersonalityMetadataFile(new URL('../../public/cards/catalog.js', import.meta.url)).toString();
export const catalog = JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']') + 1));

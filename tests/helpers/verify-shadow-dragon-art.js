import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {beforeShadowDragonEmblem} from './pre-shadow-dragon-complete-emblem.js';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function verifyShadowDragonArt({batch, assets, sources, printReview, reviewRoot, editableRoot, readAsset = beforeShadowDragonEmblem}) {
  const files = new Map(assets.map(file => [file.source, file]));
  assert.equal(assets.length, 100);
  assert.equal(files.size, 100);
  assert.equal(sources.length, 50);
  assert.equal(printReview.length, 50);
  for (const [index, card] of batch.entries()) {
    const source = sources[index];
    const print = printReview[index];
    const audit = JSON.parse(readFileSync(reviewRoot + '/' + print.export_proof));
    assert.equal(source.id, card.id);
    assert.equal(audit.id, card.id);
    assert.equal(print.title, card.name);
    assert.equal(digest(readFileSync(editableRoot + '/' + source.svg)), audit.svg_sha256, card.id);
    assert.equal(digest(readFileSync(editableRoot + '/' + source.artwork_path)), audit.art_sha256, card.id);
    for (const [field, scale, reviewed] of [['image', 1, print.display_sha256], ['downloadImage', 2, print.download_sha256]]) {
      const [path, version] = card[field].split('?v=');
      const asset = files.get('public' + path);
      assert.equal('/' + asset.destination, path);
      assert.equal(asset.sha256, reviewed);
      assert.equal(version, reviewed.slice(0, 12));
      const bytes = readAsset(asset.source);
      assert.equal(digest(bytes), reviewed, card.id);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
      const packed = bytes.readUInt32LE(21);
      assert.deepEqual([1 + (packed & 16383), 1 + ((packed >>> 14) & 16383)], [1060 * scale, 1484 * scale]);
    }
  }
}

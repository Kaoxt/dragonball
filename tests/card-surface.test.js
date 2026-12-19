import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../public/cards/catalog.js';
import {isHiTech,isUltraRare,usesBrushedFoil,finishForImage,cardGeometry} from '../public/card-surface.js';
import {ultraRareMask} from '../public/ultra-rare-profiles.js';
import {existsSync, readFileSync} from 'node:fs';

test('all current Hi-Tech cards are recognized from metadata or the legacy HT identifier', () => {
  const cards=catalog.filter(isHiTech);
  assert.equal(cards.filter(c=>c.set==='Saiyan Saga').length,7);
  assert.equal(cards.filter(c=>c.set==='Trunks Saga').length,10);
  for(const card of cards){
    assert.equal(finishForImage(card.image)?.id,card.id);
    assert.equal(finishForImage(card.image.split('?')[0]+ '?v=older')?.id,card.id);
    assert.equal(finishForImage(card.image.replace('.webp','.jpg'))?.id,card.id);
    assert.equal(finishForImage(card.downloadImage)?.id,card.id);
  }
});
test('standard art, private backs, and external custom art never acquire a rarity finish', () => {
  for(const c of catalog.filter(c=>!isHiTech(c)&&!usesBrushedFoil(c)))assert.equal(finishForImage(c.image),null,c.id);
  for(const src of ['',null,'/assets/dragon-ball-online-card-back.webp?v=burnt-red-1','https://example.com/assets/cards/trunks-195-vegeta.webp','javascript:alert(1)','data:image/svg+xml,test'])assert.equal(finishForImage(src),null);
  assert.equal(finishForImage('https://dragonballocg.com/assets/cards/trunks-195-vegeta.webp')?.id,'trunks-195-vegeta');
});

test('all catalog Ultra Rares use their catalog identity and the appropriate masks', () => {
  const cards = catalog.filter(isUltraRare);
  assert.equal(cards.length, 57);
  const super17 = cards.filter(card => card.set === 'Super 17 Saga');
  assert.deepEqual(super17.map(card => card.number), ['151','152','153','154']);
  assert.deepEqual(cards.filter(card => card.set === 'Lost Episodes Saga').map(c => c.number).sort(), ['151','152','153','154']);
  const shadowDragons = cards.filter(card => card.set === 'Shadow Dragon Saga');
  assert.deepEqual(shadowDragons.map(card => card.number), ['237','238','239','240','241','242','243','244']);
  for (const card of [...shadowDragons, ...super17]) {
    for (const url of [card.foilImage, card.foilDownloadImage]) {
      assert.equal(finishForImage(url, undefined, {includePrinted:true})?.id, card.id);
    }
  }
  assert.deepEqual(cards.filter(c=>c.set==='Baby Saga').map(c=>c.number), ['246','247','248','249','250','251','252','253']);
  assert.deepEqual(cards.filter(c=>c.set==='Kid Buu Saga').map(c=>c.number), ['124','125']);
  assert.deepEqual(cards.filter(c => c.set === 'Fusion Saga').map(c => c.number), ['124','125']);
  assert.deepEqual(cards.filter(c => c.set === 'Majin Buu Saga').map(c => c.number), ['150','151','152','153']);
  assert.deepEqual(cards.filter(c => c.set === 'Babidi Saga').map(c => c.number), ['122','123']);
  assert.deepEqual(Object.fromEntries(['Saiyan Saga','Frieza Saga','Trunks Saga','Androids Saga','Cell Saga','Cell Games Saga','World Games Saga'].map(set => [set,cards.filter(c=>c.set===set).length])),
    {'Saiyan Saga':4,'Frieza Saga':2,'Trunks Saga':5,'Androids Saga':2,'Cell Saga':4,'Cell Games Saga':2,'World Games Saga':4});
  for (const card of cards) {
    for (const src of [card.image,card.downloadImage,card.image.split('?')[0]+'?v=old',card.image.replace('.webp','.jpg')]) {
      assert.equal(finishForImage(src)?.id,card.id);
    }
    const mask = new URL('../public'+ultraRareMask(card),import.meta.url);
    assert.ok(existsSync(mask), card.id);
    assert.match(readFileSync(mask,'utf8'), /fill="black"/, 'rules panel protected');
    if (['World Games Saga','Cell Games Saga','Babidi Saga','Majin Buu Saga','Fusion Saga','Kid Buu Saga','Baby Saga','Super 17 Saga','Shadow Dragon Saga','Lost Episodes Saga'].includes(card.set)) {
      assert.equal(ultraRareMask(card), '/card-effects/ultra-rare/generic-v3.svg');
    } else {
      assert.match(readFileSync(mask,'utf8'), /fill="#0d0d0d"/, 'character protection');
    }
    assert.equal(finishForImage('https://example.com'+card.image),null);
    assert.match(ultraRareMask({...card,image:card.image+'new'}), /generic-v[23]\.svg$/, 'revised art never gets an old silhouette');
  }
  assert.equal(isUltraRare({name:'Ultra Rare Goku',rarity:'Rare'}),false);
});


test('physical card corners stay circular in both orientations and depth scales with short edge', () => {
  for (const [width,height,displayedWidth] of [[1060,1484,360],[1484,1060,504],[1060,1484,180]]) {
    const {radiusX,radiusY,depth} = cardGeometry(width,height,displayedWidth);
    const displayedHeight = displayedWidth * height / width;
    const short = Math.min(displayedWidth,displayedHeight);
    assert.ok(Math.abs(displayedWidth * radiusX / 100 - short * .05) < 1e-9);
    assert.ok(Math.abs(displayedHeight * radiusY / 100 - short * .05) < 1e-9);
    assert.ok(Math.abs(depth - short * .0125) < 1e-9);
    assert.ok(depth < short * .015, 'thinner than the approved initial preview');
  }
});

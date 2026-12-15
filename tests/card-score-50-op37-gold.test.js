import {beforeStarburst} from './helpers/pre-gt-inline-starburst.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {previousArray as throughScore} from './helpers/pre-cosmic-anthology-completion.js';
import {cardPath,catalogRoute,promoCategory,cardInSet,PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {createBackerSystem} from '../public/cards/gt-backers.js';
import {finishForImage} from '../public/card-surface.js';
import {finishDownload} from '../public/cards/finish-download.js';
import {addCard,createDeck} from '../public/decks/store.js';
import {decodeDeck,encodeDeck} from '../public/decks/deck-code.js';
import {powerChart} from '../public/personality-power.js';
import {portraitCharacter,portraitUrl} from '../public/arena-portraits.js';
import {attackPower,defensePower} from '../public/card-play.js';
import {previousArray} from './helpers/pre-score-50-op37-gold.js';

const catalog = throughScore('public/cards/catalog.js');
const codeCardIds = throughScore('public/decks/code-card-ids.js');
const dir = 'tools/card-corrections/v3-score-50-op37-gold/';
const load = path => JSON.parse(readFileSync(path));
const release = load(dir+'release.json');
const additions = load(dir+release.catalogAdditions);
const byNumber = number => additions.find(c => c.number === number);
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');

test('Score extras preserve earlier prints, paths and compact IDs and appear in both saga and promotional views', async () => {
  assert.equal(additions.length,50);
  assert.deepEqual(catalog,[...previousArray('public/cards/catalog.js'),...additions]);
  assert.deepEqual(codeCardIds,[...previousArray('public/decks/code-card-ids.js'),...additions.map(c => c.id)]);
  assert.equal(new Set(codeCardIds).size,codeCardIds.length);
  assert.equal(new Set(catalog.map(c => c.id)).size,catalog.length);
  const groups = Object.groupBy(additions,promoCategory);
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([k,v]) => [k,v.length])),{
    'Villain Invasion':16, 'Organized Play Tournament Promos':8, 'Lost Episodes Saga Previews':6,
    'Shadow Dragon League Redemption':5, 'Hi-Tech Promos':2, 'Lost Villains':7, 'Puppet Show':6
  });
  const deck = createDeck();
  for (const c of additions) {
    const z = /^(PS|LV)/.test(c.number);
    assert.equal(c.set,z ? 'World Games Saga' : 'Shadow Dragon Saga');
    assert.equal(c.game,z ? 'Dragon Ball Z' : 'Dragon Ball GT');
    assert.equal(c.status,'Ready');
    assert.equal(catalogRoute(cardPath(c),catalog).card.id,c.id);
    assert.ok(cardInSet(c,PROMOTIONAL_SET) && cardInSet(c,c.set));
    if (!c.gtHiTech) addCard(deck,c,c.type === 'Sensei' ? 'sensei' : 'cards');
  }
  const decoded = await decodeDeck(await encodeDeck(deck),catalog);
  assert.deepEqual(decoded.cards,deck.cards);
  assert.equal(decoded.sensei.id,byNumber('LV4').id);
  assert.equal(byNumber('LV4').senseiDeckSize,1);
  for (const number of ['LV3','LV7']) {
    assert.throws(() => addCard(deck,byNumber(number),'senseiDeck'),/limited to one per deck/);
  }
});

test('all 104 regular and foil assets match the approved exports, source and audit records', () => {
  const sources = load(release.editableRoot+'/cards.json');
  const art = load(dir+release.review);
  const rules = load(dir+release.rulesReview);
  const foil = load(dir+'foil/finish-audit.json');
  const assets = new Map(load(dir+release.assetManifest).map(a => [a.source,a]));
  assert.equal(assets.size,104);
  for (const [i,c] of additions.entries()) {
    const src = sources[i], review = art[i], proof = load(dir+review.render_checks);
    assert.deepEqual([src.id,review.number,proof.id,rules[i].number],[c.id,c.number,c.id,c.number]);
    assert.deepEqual([c.name,c.rules,c.endurance,c.printedCost,c.rarityStars],
      [src.name,src.modern_rules,src.endurance,src.printed_cost,src.rarity_stars]);
    assert.equal(c.rules,rules[i].modern_rules);
    assert.equal(hash(release.editableRoot+'/'+rules[i].original_scan),rules[i].original_scan_sha256);
    assert.equal(hash(release.editableRoot+'/'+src.svg),proof.svg_sha256);
    assert.equal(hash(release.editableRoot+'/'+src.artwork_path),proof.art_sha256);
    assert.equal(proof.art_sha256,review.illustration_sha256);
    assert.ok(proof.v3.native_outlined_text && proof.v3.fixed_category_svg_matches && proof.v3.visible_ink_anchors_verified);
    for (const finish of c.gtHiTech ? ['regular','foil'] : ['regular']) {
      const special = finish === 'foil';
      const audit = special ? foil.find(f => f.number === c.number) : proof;
      for (const [key,field,scale] of [['image',special?'foilImage':'image',1],['download',special?'foilDownloadImage':'downloadImage',2]]) {
        const info = audit.exports[key];
        const asset = assets.get(special ? info.path : src[key]);
        assert.ok(special ? info.protected_pixels_unchanged > 0 : info.native_png_pixel_match);
        assert.equal(c[field],'/'+asset.destination+'?v='+asset.sha256.slice(0,12));
        assert.equal(info.sha256,asset.sha256);
        const bytes = beforeStarburst('public/'+asset.destination);
        assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
        assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L');
        const packed = bytes.readUInt32LE(21);
        assert.deepEqual([(packed & 16383)+1,((packed >>> 14)&16383)+1],[1060*scale,1484*scale]);
        assets.delete(asset.source);
      }
    }
  }
  assert.equal(assets.size,0);
  assert.ok(byNumber('OP37').image.endsWith('?v=05f0e4e80c13'));
});

test('published GT and Z personalities retain the supplied OCG charts and both new Hi-Tech cards resolve every eligible Backer', async () => {
  const system = createBackerSystem(catalog);
  const personalities = additions.filter(c => c.type === 'Main Personality');
  assert.equal(personalities.length,26);
  for (const c of personalities) {
    assert.ok(existsSync('public'+portraitUrl(portraitCharacter(c))));
    assert.equal(c.powerStages.length,c.game === 'Dragon Ball GT' ? 17 : 11);
    assert.deepEqual(c.powerLevels,c.powerStages.toReversed());
    if (!c.gtHiTech) assert.deepEqual(powerChart({id:c.id}),c.powerLevels);
  }
  assert.equal(byNumber('VI12').pur,6);
  assert.equal(byNumber('HT5').powerStages[6],14798000);
  for (const hi of [byNumber('HT4'),byNumber('HT5')]) {
    assert.equal(powerChart(hi),null);
    assert.deepEqual(hi.gtHiTech.inherit,{stages:[0,1,2,3,4,5],pur:true,power:true});
    assert.equal(finishForImage(hi.image).id,hi.id);
    assert.equal(finishDownload(hi,'foil').href,hi.foilDownloadImage);
    let eligible = 0;
    for (const backer of catalog.filter(c => c.gtBacker)) {
      const style = backer.gtBacker.style || 'Blue';
      if (!system.eligible(hi,backer,style)) continue;
      const result = system.resolve(hi,backer,style);
      assert.deepEqual(result.stages,[...backer.gtBacker.stages,...hi.powerStages.slice(6)]);
      assert.equal(result.pur,backer.gtBacker.pur);
      assert.equal(result.power.rules,backer.gtBacker.power.rules);
      eligible++;
    }
    assert.ok(eligible > 0);
    const deck = createDeck();
    addCard(deck,hi,'personalities');
    deck.tokui = 'Orange';
    deck.backer = system.choices(deck)[0];
    const decoded = await decodeDeck(await encodeDeck(deck),catalog);
    assert.ok(decoded.personalities.some(c => c?.id === hi.id));
    assert.equal(decoded.backer.id,deck.backer.id);
  }
});

test('attack panels, Starburst, zero Endurance and immediate defenses match the release', () => {
  for (const c of additions.filter(c => c.attackPanel)) {
    const a = attackPower(c,c.level ? 'mp' : 'hand');
    const {stages,life_cards:life} = c.attackPanel;
    assert.equal(a.damage,life ? life+' life cards' : (stages.base === 'AT' ? 'AT +'+stages.modifier : stages)+' stages',c.id);
    assert.equal(a.type,c.printedCost ? 'energy' : 'physical',c.id);
  }
  for(const number of ['OP36','OP37','OP43','Pre4','L0-3','L0-5']) {
    assert.equal(byNumber(number).endurance,0);
    assert.match(byNumber(number).rules,/^Endurance 0\./);
  }
  for(const number of ['Pre4','L0-3']) assert.equal(byNumber(number).starburst,true);
  for(const type of ['physical','energy']) {
    assert.equal(defensePower(byNumber('Pre4'),'hand',{type}).outcome,'blocked');
    for(const [n,zone] of [['L0-3','hand'],['LV5','mp']]) {
      assert.equal(defensePower(byNumber(n),zone,{type})?.outcome,type === 'physical' ? 'blocked' : undefined);
    }
  }
});

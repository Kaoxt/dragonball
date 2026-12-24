import {catalog} from '../../public/cards/catalog.js';
import {createDeck, addCard, exportDeck} from '../../public/decks/store.js';
import {parseDeck} from '../../public/game.js';
import {syncDiscussions} from './deck-discussions.js';
import {collection} from './official-deck-lists.js';

const release = 'official-decks-2026-12-24';
const publisher = {id: 'publisher:dragonballocg'};

function buildDecks() {
  const byId = new Map(catalog.map(card => [card.id, card]));
  return collection.map(({name, tokui, advancement, starting, life, side}) => {
    const deck = {...createDeck(), name, tokui, advancement, visibility: 'public'};
    for (const id of starting) addCard(deck, byId.get(id));
    for (const [zone, cards] of [['cards', life], ['senseiDeck', side]]) {
      for (const [id, quantity] of cards) {
        for (let i = 0; i < quantity; i++) addCard(deck, byId.get(id), zone);
      }
    }
    const {warnings} = parseDeck(exportDeck(deck));
    if (warnings.length) throw new Error(name + ' failed deck checks');
    return deck;
  });
}

// Publish once, including the standard discussion for each share. A site-owned
// forum identity has no login, sessions, personal deck library or admin rights.
// Never match an existing member by display name or restore moderated entries.
export function publishOfficialDecks(db) {
  return db.transaction(() => {
    if (db.prepare('SELECT 1 FROM auth_settings WHERE key=?').bind(release).first()) return false;
    const decks = buildDecks();
    const member = crypto.randomUUID();
    db.prepare('INSERT INTO forum_members(id,user_id,author,avatar_color,about,created_at) VALUES(?,?,?,?,?,?)')
      .bind(member, publisher.id, 'Dragon Ball OCG', '#ca1030',
        'OCG deck builds inspired by classic Expanded strategies.', new Date().toISOString()).run();
    syncDiscussions(db, publisher, decks, new Map());
    for (const deck of decks) {
      db.prepare('INSERT INTO public_decks(share_id,user_id,deck_id,data) VALUES(?,?,?,?)')
        .bind(crypto.randomUUID(), publisher.id, deck.id, JSON.stringify(deck)).run();
    }
    db.prepare('INSERT INTO auth_settings(key,value) VALUES(?,?)').bind(release, member).run();
    return true;
  });
}

import {deckList, element} from './decks/presentation.js?v=20261228-avatars';
import {gallery} from './decks/card-gallery.js';
import {deckSize} from './decks/store.js?v=20261228-avatars';

const $ = id => document.getElementById(id);
const clock = new Intl.DateTimeFormat(undefined, {hour:'2-digit', minute:'2-digit'});

// Only table milestones belong in the conversation. Keep turn details in the Battle Log.
function conversation(game) {
  const names = game.players.map(p => p.name);
  const milestones = game.log.filter(({chatSeat, text}) => chatSeat == null && names.some(name =>
    text === name + ' joined the table.' || text === name + ' conceded the game.' ||
    text.startsWith(name + ' wins by ')));
  // Older rooms have no sender seat. Match the longest name, including separators.
  const legacyOwner = text => names.reduce((best,name,i) =>
    text.startsWith(name + ' : ') && name.length > (names[best]?.length || 0) ? i : best, -1);
  const chat = game.chat ?? game.log.filter(entry => legacyOwner(entry.text) >= 0);
  const rows = chat.map(entry => {
    const owner = entry.chatSeat ?? legacyOwner(entry.text);
    return {at:entry.at, owner, text:entry.text.slice(names[owner].length + 3)};
  });
  for (const {text,at} of milestones) {
    rows.push({at, owner:-1, text:text.replace(/ joined the table\.$/, ' joined the room.')});
  }
  return rows.sort((a,b) => a.at - b.at);
}

function messageRow({at, owner, text}, game, seat) {
  const time = element('time', '', clock.format(at));
  time.dateTime = new Date(at).toISOString();
  if (owner < 0) {
    const note = element('li', 'match-note');
    note.append(time, ' ', text);
    return note;
  }
  const item = element('li', owner === seat ? 'match-self' : 'match-rival');
  const heading = element('div', 'match-sender');
  heading.append(element('strong', '', game.players[owner].name), time);
  const message = element('p', '', text);
  message.dir = 'auto';
  item.append(heading, message);
  return item;
}

// Expand the submitted counts from the local catalog, never from the live piles.
function listedDeck(snapshot, catalog) {
  const card = entry => entry && {name:entry.id, ...catalog.get(entry.id), ...entry};
  const mastery = card(snapshot.mastery);
  return {
    personalities:snapshot.personalities.map(card), backer:card(snapshot.backer),
    mastery, masteryCard:mastery, sensei:card(snapshot.sensei),
    tokui:snapshot.tokui, style:snapshot.tokui,
    cards:snapshot.cards.map(card), senseiDeck:snapshot.senseiDeck.map(card)
  };
}

export function setupMatchChat(catalog) {
  const byId = new Map(catalog.map(card => [card.id, card]));
  const panel = $('match-panel'), messages = $('match-messages'), form = $('chat-form');
  const room = $('match-room'), tableChat = $('table-chat'), open = $('open-match-chat');
  const cards = $('match-deck-cards'), dialog = $('match-deck-image'), grid = $('match-gallery');
  let deck, deckKey, previous = [], follow = true;

  open.onclick = () => {
    tableChat.showModal();
    tableChat.scrollTop = 0;
    if (follow) messages.scrollTop = messages.scrollHeight;
  };
  $('close-match-chat').onclick = () => tableChat.close();
  messages.onscroll = () => {
    follow = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 40;
  };
  new ResizeObserver(() => {
    if (follow) messages.scrollTop = messages.scrollHeight;
  }).observe(messages);

  $('open-deck-image').onclick = () => {
    if (!deck) return;
    if (!grid.childElementCount) gallery(deck, grid);
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  dialog.querySelector('button').onclick = () => dialog.close();

  function renderDeck(snapshot) {
    const key = JSON.stringify(snapshot);
    if (key === deckKey) return;
    deckKey = key;
    dialog.close();
    grid.replaceChildren();
    cards.replaceChildren();
    $('match-deck').hidden = !snapshot;
    deck = snapshot && listedDeck(snapshot, byId);
    if (!deck) return;
    $('match-deck-size').textContent = deckSize(deck) + ' cards';
    cards.append(deckList(deck));
    cards.scrollTop = 0;
  }

  function waitingActions(game, seat, loading, format) {
    const player = game.players[seat], opponent = game.players[1-seat];
    const ready = player.loaded && opponent?.loaded;
    const status = !player.loaded ? (loading ? 'Loading your deck…' : 'Choose a deck to continue.')
      : !opponent ? (game.publicTable ? 'Waiting for an opponent…' : 'Invite an opponent to join.')
      : !ready ? 'Waiting for ' + opponent.name + ' to load a deck…'
      : seat === 0 ? 'Both decks loaded' : 'Waiting for ' + opponent.name + ' to start…';
    if ($('match-status').textContent !== status) $('match-status').textContent = status;
    $('match-format').textContent = format || '';
    $('leave-match').hidden = player.loaded ? !!opponent : loading;
    $('leave-match').textContent = player.loaded ? 'Back to Lobby' : 'Choose Deck in Lobby';
    $('copy-invite').hidden = !!opponent;
    $('match-start').hidden = seat !== 0;
    $('match-start').disabled = !ready;
  }

  function render(game, seat, loading, format) {
    const waiting = game.status === 'waiting';
    room.hidden = !waiting;
    open.hidden = waiting;
    $('match-actions').hidden = !waiting;
    $('match-format').hidden = !waiting;
    $('close-match-chat').hidden = waiting;
    if (waiting) waitingActions(game, seat, loading, format);
    // Move the conversation only once at setup, keeping the draft and history.
    if (!waiting && panel.parentElement !== tableChat) {
      $('deck-card-lightbox')?.close();
      dialog.close();
      tableChat.append(panel);
    }
    if (panel.hidden) {
      panel.hidden = false;
      $('match-chat').append(form);
      form.querySelector('span').hidden = false;
    }
    renderDeck(game.players[seat].decklist);
    const rows = conversation(game);
    const keys = rows.map(row => JSON.stringify(row));
    // Preserve the scroll position and only announce newly appended messages.
    let kept = 0;
    for (const key of previous) {
      if (keys[kept] === key) kept++;
      else messages.children[kept].remove();
    }
    if (kept < rows.length) {
      messages.append(...rows.slice(kept).map(row => messageRow(row, game, seat)));
      if (follow || rows.at(-1).owner === seat) messages.scrollTop = messages.scrollHeight;
    }
    previous = keys;
  }

  function reset() {
    tableChat.close();
    open.hidden = room.hidden = panel.hidden = true;
    room.append(panel);
    $('arena-log-pane').append(form);
    form.querySelector('span').hidden = true;
    form.reset();
    follow = true;
    previous = [];
    messages.replaceChildren();
    renderDeck(undefined);
  }
  return {render, reset};
}

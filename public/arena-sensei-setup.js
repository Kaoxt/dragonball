import {isLandscapeCard} from './cards/card-view.js';
export function needsSenseiChoice(game, seat) {
  const player = game?.players?.[seat];
  const cards = player?.zones?.senseiDeck;
  return game?.status === 'setup' && !!player && !player.ready && !player.senseiSwapped &&
    (Array.isArray(cards) ? cards.length : cards?.count || 0) > 0;
}

export function setupSenseiChoice(send, current, cardImage) {
  const dialog = document.getElementById('sensei-setup');
  const choices = document.getElementById('sensei-setup-cards');
  const outgoing = document.getElementById('sensei-outgoing-cards');
  const confirm = dialog.querySelector('[data-confirm-sensei]');
  const detail = document.getElementById('sensei-selection-detail');
  let opened;
  const close = () => { opened = null; if (dialog.open) dialog.close(); };
  const selected = root => [...root.querySelectorAll('input:checked')].map(input => input.value);
  const validPlayer = () => {
    const {game, seat} = current();
    return opened && game?.matchId === opened.matchId && seat === opened.seat &&
      needsSenseiChoice(game, seat) ? game.players[seat] : null;
  };
  const update = () => {
    const player = validPlayer(), count = selected(choices).length;
    const chosenOutgoing = selected(outgoing).length;
    confirm.disabled = !player || !count || count > player.zones.deck.count ||
      !!player.piccoloSwapCards && count !== chosenOutgoing;
    detail.textContent = player?.piccoloSwapCards
      ? `${count} Sensei ${count === 1 ? 'card' : 'cards'} selected · ${chosenOutgoing} Life Deck ${chosenOutgoing === 1 ? 'card' : 'cards'} selected. Choose equal numbers.`
      : `${count} selected · ${count} random Life Deck ${count === 1 ? 'card' : 'cards'} will move to your Sensei Deck.`;
  };
  const fill = (root, cards) => {
    root.replaceChildren(...cards.map(card => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox'; input.value = card.uid;
      label.append(input);
      const source = cardImage(card);
      if (source) {
        const image = document.createElement('img');
        if (isLandscapeCard(card)) image.classList.add('arena-landscape-thumb');
        image.src = source; image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
        label.append(image);
      }
      const name = document.createElement('span'); name.textContent = card.name;
      label.append(name); return label;
    }));
  };
  dialog.addEventListener('change', update);
  dialog.addEventListener('close', () => { opened = null; });
  dialog.querySelector('[data-close-sensei]').addEventListener('click', close);
  dialog.querySelector('[data-skip-sensei]').addEventListener('click', () => {
    if (!validPlayer()) { close(); return; }
    close(); send({type: 'ready'});
  });
  confirm.addEventListener('click', () => {
    update(); if (confirm.disabled) return;
    const action = {type: 'senseiSwap', uids: selected(choices)};
    if (validPlayer().piccoloSwapCards) action.deckUids = selected(outgoing);
    close(); send(action);
  });
  return {
    close,
    sync() { if (opened && !validPlayer()) close(); },
    open() {
      const {game, seat} = current();
      if (!needsSenseiChoice(game, seat)) return;
      const player = game.players[seat];
      opened = {matchId: game.matchId, seat};
      fill(choices, player.zones.senseiDeck);
      fill(outgoing, player.piccoloSwapCards || []);
      document.getElementById('sensei-outgoing').hidden = !player.piccoloSwapCards;
      document.getElementById('sensei-setup-detail').textContent = player.piccoloSwapCards
        ? 'Piccolo Sensei lets you choose the Life Deck cards to swap out. The cards you bring in are revealed; the cards moved out stay private.'
        : 'Choose any cards to bring into your Life Deck. Arena reveals your choices, swaps out an equal number from the top of your shuffled Life Deck privately, then shuffles again.';
      update(); dialog.showModal();
      choices.querySelector('input')?.focus();
    }
  };
}

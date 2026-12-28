// Use a fresh Web Crypto sample for each choice. Discard the incomplete
// interval at the end of the Uint32 range so every index is equally likely.
export function randomInt(size) {
  const range = 2 ** 32;
  if (!Number.isInteger(size) || size < 1 || size > range) throw new RangeError('Invalid random choice size.');
  const limit = range - range % size;
  const sample = new Uint32Array(1);
  do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
  return sample[0] % size;
}

export function shuffleCards(cards) {
  // Fisher–Yates includes the current index. A fair shuffle can leave a
  // card in place, and copies of the same printing can still be adjacent.
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  // A previously seen card must not be trackable after it is shuffled.
  for (const card of cards) card.uid = crypto.randomUUID();
}

export function shuffleLifeDeck(game, seat) {
  const player = game.players[seat];
  shuffleCards(player.zones.deck);
  player.searching = false;
  // Several effects can shuffle decks during a single action. Both seats
  // need the animation for each affected pile without learning the order.
  const version = game.version + 1;
  if (game.lastShuffle?.version !== version) game.lastShuffle = {version, owners:[]};
  if (!game.lastShuffle.owners.includes(seat)) game.lastShuffle.owners.push(seat);
}

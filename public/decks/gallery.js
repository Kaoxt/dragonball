// Covers always come from a deck's starting cards and the current catalog.
// Never use a saved URL or an Ally as a gallery image.
const masteryStyles = new Set(['Black', 'Blue', 'Freestyle', 'Namekian', 'Orange', 'Red', 'Saiyan']);

export function masteryCoverImage(card) {
  if (card?.type !== 'Mastery' || !masteryStyles.has(card.style)) return null;
  return `/assets/deck-covers/${card.style.toLowerCase()}.webp`;
}

export function coverChoices(deck, catalogById) {
  const choices = [...deck.personalities.filter(Boolean), deck.mastery].filter(Boolean);
  const seen = new Set();
  return choices.flatMap(saved => {
    const card = catalogById.get(saved.id);
    if (!card?.image || seen.has(card.id)) return [];
    if (card.type !== 'Main Personality' && card.type !== 'Personality' && card.type !== 'Mastery') return [];
    seen.add(card.id);
    return [card];
  });
}

export function deckCover(deck, catalogById) {
  const choices = coverChoices(deck, catalogById);
  return choices.find(card => card.id === deck.coverCardId) || choices[0] || null;
}

export function sortedDecks(decks, sort = 'updated') {
  const stamp = deck => Date.parse(deck.updatedAt || deck.createdAt || '') || 0;
  return [...decks].sort((a, b) => sort === 'name'
    ? a.name.localeCompare(b.name, undefined, {numeric: true, sensitivity: 'base'})
    : stamp(b) - stamp(a) || a.name.localeCompare(b.name));
}

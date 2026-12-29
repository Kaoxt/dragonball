const masteryStyles = new Set(['Black', 'Blue', 'Freestyle', 'Namekian', 'Orange', 'Red', 'Saiyan']);

export function masteryCoverImage(card) {
  if (card?.type !== 'Mastery' || !masteryStyles.has(card.style)) return null;
  return `/assets/deck-covers/${card.style.toLowerCase()}.webp`;
}

export function sortedDecks(decks, sort = 'updated') {
  const stamp = deck => Date.parse(deck.updatedAt || deck.createdAt || '') || 0;
  return [...decks].sort((a, b) => sort === 'name'
    ? a.name.localeCompare(b.name, undefined, {numeric: true, sensitivity: 'base'})
    : stamp(b) - stamp(a) || a.name.localeCompare(b.name));
}

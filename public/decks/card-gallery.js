import {cardViewImage, thumbnailLayout} from '../cards/card-view.js';
import {gtBackers} from '../cards/gt-backers.js';
import {element, link, previewLink} from './presentation.js?v=20261228-avatars';
import {cardPath} from '../cards/card-links.js';

function cardFigure(original, deck) {
  let card = original;
  if (deck.personalities.some(p => p?.id === original.id)) {
    try { card = gtBackers.preview(original, deck); }
    catch {} // Show the printed face when a Backer is unavailable.
  }
  const figure = element('figure');
  const caption = original === deck.backer
    ? 'GT Backer · ' + card.name + ' · Excluded from total'
    : (card.qty || 1) + ' × ' + card.name;
  let url;
  try { if (card.image) url = new URL(card.image, location.origin); }
  catch {} // Keep a readable caption even if the saved URL is invalid.
  if (url && (url.protocol === 'https:' || url.origin === location.origin)) {
    const img = element('img');
    img.src = cardViewImage(url.href);
    img.alt = card.name;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    const open = link('', card.set && card.number != null ? cardPath(card) : img.src, 'gallery-card');
    open.setAttribute('aria-label', 'Preview ' + card.name);
    open.dataset.layout = thumbnailLayout(card);
    open.append(img);
    figure.append(previewLink(open, card));
  }
  figure.append(element('figcaption', '', caption));
  return figure;
}

export function gallery(deck, grid) {
  const stack = deck.personalities.filter(Boolean);
  const extras = [deck.mastery, deck.sensei].filter(Boolean);
  const groups = [['Main Personality', stack]];
  if (extras.length) groups.push(['Mastery and Sensei', extras]);
  groups.push(['Life Deck', deck.cards], ['Sensei Deck', deck.senseiDeck]);
  for (const [title, cards] of groups) {
    const section = element('section', 'account-card');
    const count = cards.reduce((n, c) => n + (c.qty || 1), 0);
    section.append(element('h2', '', title + ' · ' + count));
    // Keep the Backer with the Main Personality without counting it as a level.
    if (cards === stack) {
      if (deck.backer) stack.push(deck.backer);
      else if (gtBackers.needsBacker(deck)) section.append(element('p', '', 'GT Backer required · No Backer selected'));
    }
    const list = element('div', 'shared-card-grid');
    for (const card of cards) list.append(cardFigure(card, deck));
    section.append(cards.length ? list : element('p', '', 'No cards.'));
    grid.append(section);
  }
}

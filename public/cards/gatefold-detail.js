import {gatefoldPair, gatefoldPowers} from './gatefolds.js';

const iconNames = {constant:'Constant power', attack:'Attack', block:'Block'};

function powerLines(face, doc, tag) {
  const powers = gatefoldPowers(face);
  return powers.map(({type, rule}, index) => {
    const line = doc.createElement(tag);
    line.className = 'gatefold-rule';
    if (type === 'attack' && powers[index - 1]?.type === 'attack') line.className += ' gatefold-separate-attack';
    if (iconNames[type]) {
      const icon = doc.createElement('span');
      icon.className = 'gatefold-icon gatefold-' + type;
      icon.setAttribute('role','img');
      icon.setAttribute('aria-label',iconNames[type]);
      line.append(icon);
    }
    line.append(rule);
    return line;
  });
}

export function renderPersonalityRules(container, card, doc = document) {
  const face = gatefoldPair(card)?.find(face => face.id === card.id);
  if (face) container.replaceChildren(...powerLines(face, doc, 'span'));
  else container.textContent = card.rules || '';
}

export function renderGatefoldDetail(container, card, doc = document) {
  const pair = gatefoldPair(card);
  if (!pair) {
    container.replaceChildren();
    container.hidden = true;
    return;
  }
  if (container.firstElementChild?.dataset.faceId === card.id) return;
  const details = doc.createElement('details');
  details.dataset.faceId = card.id;
  const summary = doc.createElement('summary');
  summary.textContent = 'Open Hi-Tech';
  details.append(summary);

  for (const face of pair) {
    const heading = doc.createElement('h3');
    heading.textContent = 'Level ' + face.level + ' · #' + face.number;
    const image = doc.createElement('img');
    image.className = 'gatefold-print';
    image.src = '/assets/gatefolds/buu-' + face.number + '.jpg';
    image.loading = 'lazy';
    image.alt = (face.level === 1 ? 'Front' : 'Opened interior') + ' of the original ' + face.name + ' Hi-Tech, #' + face.number;
    details.append(heading, image);
    details.append(...powerLines(face, doc, 'p'));
  }
  details.addEventListener('toggle', () => {summary.textContent = details.open ? 'Close Hi-Tech' : 'Open Hi-Tech';});
  container.replaceChildren(details);
  container.hidden = false;
}

import {gtBackers} from './cards/gt-backers.js';
import {catalog} from './cards/catalog.js';
import {needsLandscapeRotation} from './cards/card-view.js';
import {createLiveFoil} from './live-card-foil.js';

// Resolve the actual catalog image, including legacy saved-deck URLs. Never
// infer a finish from an opponent's hidden card, a name, or an external image.
export function isHiTech(card) {
  return /hi[\s-]?tech/i.test(card?.rarity || '') || /(?:^|-)ht(?:-|$)/i.test(card?.id || '');
}
export function isUltraRare(card) {
  return /^ultra[\s-]+rare$/i.test(card?.rarity?.trim() || '');
}
export function usesBrushedFoil(card) {
  return isUltraRare(card) || card?.foilProfile === 'brushed-v3' || Boolean(card?.foilCapable && card.foilImage);
}
const finishImages = new Map();
const printedFoils = new Set();
for (const card of catalog) {
  if (!(card.foilImage || isHiTech(card) || usesBrushedFoil(card))) continue;
  for (const source of [card.image, card.downloadImage, card.foilImage, card.foilDownloadImage]) {
    if (source) finishImages.set(source.split('?')[0], card);
  }
  for (const foil of [card.foilImage, card.foilDownloadImage]) {
    if (foil) printedFoils.add(foil.split('?')[0]);
  }
}
// Older saved decks may still refer to the original published image.
for (const [path, card] of [...finishImages]) {
  let previous = path;
  while (true) {
    const original = previous.replace(/-(?:no-silhouette|art-review|powers|opened|paint)\.webp$/, '.webp');
    if (original === previous) break;
    if (!finishImages.has(original)) finishImages.set(original, card);
    if (printedFoils.has(path)) printedFoils.add(original);
    previous = original;
  }
}
export function finishForImage(source, origin = 'https://dragonballocg.com', {includePrinted = false} = {}) {
  if (!source) return null;
  try {
    const url = new URL(source, origin);
    if (url.origin !== new URL(origin).origin) return null;
    if (url.pathname === '/api/cards/gt-composite') {
      const tokui = url.searchParams.get('tokui') || '';
      const {card, backer} = gtBackers.resolve(url.searchParams.get('hiTech'),url.searchParams.get('backer'),tokui);
      return {...card, image:url.pathname+url.search, downloadImage:gtBackers.imageURL(card,backer,tokui,true)};
    }
    const path = url.pathname.replace(/\.jpg$/, '.webp');
    if (!includePrinted && printedFoils.has(path)) return null;
    return finishImages.get(path) || null;
  } catch { return null; }
}

// The approved reference has circular corners at 5% of the short edge.
// The 1.25% stock depth adds a little body while staying below the 1.5% preview.
export function cardGeometry(width, height, displayedWidth) {
  const short = Math.min(width, height);
  return {radiusX: 5 * short / width, radiusY: 5 * short / height,
    depth: Math.max(0, displayedWidth) * short / width * .0125};
}

export function setupCardSurface(image) {
  const doc = image.ownerDocument || document;
  const element = doc.createElement('div'); element.className = 'card-object';
  const face = doc.createElement('div'); face.className = 'card-face';
  image.replaceWith(element);
  // Closely spaced planes form a thin gray card stock edge under the face.
  for (let i = 12; i >= 1; i--) {
    const edge = doc.createElement('span'); edge.className = `card-stock card-stock-${i}`;
    edge.style.setProperty('--stock-step', String(i / 12));
    edge.setAttribute('aria-hidden', 'true'); element.append(edge);
  }
  element.append(face); face.append(image);
  const effects = doc.createElement('div'); effects.className = 'card-finish'; effects.setAttribute('aria-hidden', 'true');
  face.append(effects);
  let foil, selectedFinish = 'foil', tiltX = 0, tiltY = 0;
  function reflect(x = 0, y = 0) {
    tiltX=x; tiltY=y;
    if (!effects.hidden) foil?.reflect(x,y);
  }
  let naturalWidth = 1060, naturalHeight = 1484;
  function resize(width = element.offsetWidth) {
    const geometry = cardGeometry(naturalWidth, naturalHeight, width);
    element.style.setProperty('--card-radius-x', `${geometry.radiusX}%`);
    element.style.setProperty('--card-radius-y', `${geometry.radiusY}%`);
    element.style.setProperty('--card-depth', `${geometry.depth}px`);
  }
  // Resize only when layout changes; dragging keeps the existing transform-only path.
  const observer = globalThis.ResizeObserver && new ResizeObserver(entries => {
    const entry = entries.find(entry => entry.target === element);
    if (entry) resize(entry.contentRect.width);
  });
  observer?.observe(element);
  function refresh() {
    const source = image.getAttribute('src');
    const origin = globalThis.location?.origin || 'https://dragonballocg.com';
    const card = finishForImage(source, origin, {includePrinted:true});
    const foiled = Boolean(card) && selectedFinish === 'foil';
    // Saved decks can reference the baked edition. Render its clean front once.
    if (card && printedFoils.has(new URL(source, origin).pathname.replace(/\.jpg$/, '.webp'))) {
      image.setAttribute('src', card.image);
    }
    element.dataset.finish = foiled ? 'silver' : 'standard';
    effects.hidden = !foiled;
    if (foiled) {
      foil ||= createLiveFoil(image, effects);
      foil.refresh(card);
    } else foil?.clear();
    element.hidden = !source;
    const rotated = needsLandscapeRotation(source);
    if (rotated) element.dataset.rotateLandscape = 'true';
    else delete element.dataset.rotateLandscape;
    const width = rotated ? image.naturalHeight || 1484 : image.naturalWidth || card?.width || 1060;
    const height = rotated ? image.naturalWidth || 1060 : image.naturalHeight || card?.height || 1484;
    element.style.setProperty('--card-ratio', String(width / height));
    naturalWidth = width; naturalHeight = height; resize();
    reflect(tiltX,tiltY);
  }
  refresh();
  image.addEventListener('load', refresh);
  image.addEventListener('error', () => {element.hidden = true;foil?.clear();});
  function setFinish(value) {
    if (!['foil', 'regular'].includes(value) || value === selectedFinish) return;
    selectedFinish = value;
    refresh();
  }
  return {element, effects, reflect, refresh, setFinish, angle: () => [tiltX,tiltY]};
}

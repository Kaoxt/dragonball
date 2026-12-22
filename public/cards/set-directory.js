// Shared by the Worker and browser so set links are usable before JavaScript loads.
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

const framedCovers = new Map([
  'trunks-saga', 'fusion-saga', 'kid-buu-saga', 'baby-saga',
  'super-17-saga', 'shadow-dragon-saga', 'lost-episodes-saga'
].map(slug => [`/assets/sets/${slug}-cover.webp`, `/assets/sets/framed/${slug}-cover.webp`]));

const earlyCoverLabels = new Set(['saiyan-saga', 'frieza-saga', 'trunks-saga', 'androids-saga', 'cell-saga']);

// Detail pages use the booster lettering. Keep the original sharing images and gallery covers.
const coverHeaders = new Set([
  'cell-games-saga', 'world-games-saga', 'babidi-saga', 'majin-buu-saga', 'fusion-saga',
  'kid-buu-saga', 'promotional-cards', 'baby-saga', 'super-17-saga', 'shadow-dragon-saga',
  'lost-episodes-saga', 'gt-promotional-cards'
]);

export function setHeader(set) {
  if (!set) return null;
  const early = earlyCoverLabels.has(set.slug);
  if (!early && !coverHeaders.has(set.slug)) return null;
  const name = set.slug.replace(/-saga$/, '');
  return {
    src: `/assets/sets/${name}-booster-header.${early ? 'svg' : 'webp'}`,
    className: early ? 'booster-early' : 'booster-cover',
    alt: set.name
  };
}

function setTileHTML(set, eager) {
  const framed = set.cover && framedCovers.get(set.cover.split('?')[0]);
  const image = framed || set.cover || set.image;
  const height = set.coverHeight || (set.cover ? (framed ? 445 : 594) : 724);
  const cover = set.cover ? ' set-tile-cover' : ' set-tile-logo';
  const sizes = '(max-width:650px) 46vw, (max-width:1050px) 23vw, 260px';
  const responsive = set.cover ? ` srcset="${escapeHTML(image)} 424w, ${escapeHTML(image.replace('-cover.webp','-cover-large.webp'))} 848w" sizes="${sizes}"` : '';
  const artwork = image ? `<img src="${escapeHTML(image)}"${responsive} alt="" width="${set.cover?424:2277}" height="${height}" loading="${eager?'eager':'lazy'}" decoding="async">` : `<span class="set-tile-label">${escapeHTML(set.name)}</span>`;
  const label = set.cover && earlyCoverLabels.has(set.slug)
    ? `<img class="set-cover-label" src="/assets/sets/early-cover-labels.svg#${set.slug}" alt="" width="848" height="160" decoding="async">`
    : '';
  const count = set.comingSoon ? 'Coming soon' : `${set.count} cards`;
  return `<a class="set-tile" href="${escapeHTML(set.path)}" aria-label="${escapeHTML(set.name)}, ${count}"><span class="set-tile-art${cover}">${artwork}${label}</span><h3>${escapeHTML(set.name)}</h3><p>${count}</p></a>`;
}

export function setDirectoryHTML(sets) {
  const sections = [];
  for (const [id, title, logo, width, height] of [
    ['z', 'Dragon Ball Z', 'dragon-ball-z.svg', 400, 102],
    ['gt', 'Dragon Ball GT', 'dragon-ball-gt.webp', 480, 218]
  ]) {
    const members = sets.filter(set => set.directoryReady !== false && (set.series || 'Dragon Ball Z') === title);
    if (!members.length) continue;
    const first = sections.length === 0;
    const browse = first ? '<a class="browse-all-cards" href="/cards/all/">Browse all cards <span aria-hidden="true">→</span></a>' : '';
    const tiles = members.map((set, i) => setTileHTML(set, first && i < 3)).join('');
    const seriesLogo = `<img class="set-series-logo" src="/assets/sets/${logo}" alt="${title}" width="${width}" height="${height}">`;
    sections.push(`<section class="set-series" aria-labelledby="set-series-${id}"><div class="set-directory-heading"><h2 id="set-series-${id}">${seriesLogo}</h2>${browse}</div><div class="set-grid">${tiles}</div></section>`);
  }
  return sections.join('');
}

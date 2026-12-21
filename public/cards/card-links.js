// Shared by the database and Worker so copied URLs resolve to the same card.
export const setSlug = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const numberSlug = value => /^\d+$/.test(String(value)) ? String(Number(value)).padStart(3, '0') : String(value).toLowerCase();
export const cardPath = card => `/cards/${setSlug(card.set)}/${encodeURIComponent(numberSlug(card.number))}`;
export const setPath = name => `/cards/${setSlug(name)}/`;
const covers = Object.fromEntries([
  'saiyan-saga', 'frieza-saga', 'trunks-saga', 'android-saga',
  'cell-saga', 'cell-games-saga', 'world-games-saga', 'babidi-saga',
  'majin-buu-saga', 'fusion-saga', 'kid-buu-saga', 'promotional-cards'
].map(slug => [slug, `/assets/sets/${slug}-cover.webp?v=20261205-booster-lettering`]));
// Keep the published booster-cover file shared with older cached pages.
covers['androids-saga'] = covers['android-saga'];
const logos = {
  'shadow-dragon-saga':'/assets/sets/shadow-dragon-saga-emblem.svg?v=cd7ad46cc620',
  'kid-buu-saga':'/assets/sets/kid-buu-saga-logo.png?v=20261205-approved-banner',
  'fusion-saga':'/assets/sets/fusion-saga-logo.png?v=20261204-approved-emblem',
  'babidi-saga':'/assets/sets/babidi-saga-logo-brushed-gold.png?v=20261125-shadow-border',
  'majin-buu-saga':'/assets/sets/majin-buu-saga-logo.png?v=6bd22b7168af',
  'saiyan-saga':'/assets/sets/saiyan-saga-logo-brushed-blue.webp?v=20261026-set-banners',
  'frieza-saga':'/assets/sets/frieza-saga-logo-brushed-green.webp?v=20261026-set-banners',
  'trunks-saga':'/assets/sets/trunks-saga-logo-brushed-purple.webp?v=20261026-set-banners',
  'androids-saga':'/assets/sets/androids-saga-logo-brushed-crimson.webp?v=20261205-androids',
  'cell-saga':'/assets/sets/cell-saga-logo-brushed-blue.png?v=20261028-cell-banner',
  'cell-games-saga':'/assets/sets/cell-games-saga-logo-brushed-green.webp?v=20261104-cell-games-banner',
  'world-games-saga':'/assets/sets/world-games-saga-logo-brushed-blue-spaced.svg?v=20261107-world-games-spaced'
};
// Standalone promotional releases keep their own numbers and card URLs.
export const subsetCollections = {
  'Movie 7: Super Android 13': {
    group: 'promos-subsets', category: 'Movie 7', parentSet: 'Babidi Saga', totalCards: 34,
    image: '/assets/sets/movie-7-emblem.svg?v=20261124'
  },
  'Burger King': {group: 'promos-subsets', category: 'Burger King'},
  'Cell Games Redemptions': {group: 'promos-subsets', category: 'Cell Games Redemptions'},
  'Cell Saga Wrapper Redemptions': {group: 'promos-subsets', category: 'Cell Saga Wrapper Redemptions'},
  'X Promos': {group: 'promos-subsets', category: 'X Promos'},
  "Tuff Enuff": {"group": "promos-subsets", "category": "Tuff Enuff"},
  "Broly Movie Promos": {"group": "promos-subsets", "category": "Broly Movie Promos"},
  "Cooler Movie Promos": {"group": "promos-subsets", "category": "Cooler Movie Promos"},
  "Infogrames / Game Boy": {"group": "promos-subsets", "category": "Infogrames / Game Boy"},
  "Irwin Toys": {"group": "promos-subsets", "category": "Irwin Toys"},
  "World Championships": {"group": "promos-subsets", "category": "World Championships"},
  "Movie 8: Broly – The Legendary Super Saiyan": {"group": "promos-subsets", "category": "Movie 8", "parentSet": "Majin Buu Saga", "totalCards": 36},
  "Movie 9: Bojack Unbound": {"group": "promos-subsets", "category": "Movie 9", "parentSet": "Kid Buu Saga", "totalCards": 36},
  "Cosmic Anthology": {"group": "promos-subsets", "category": "Cosmic Anthology"},
  "League Promos": {"group": "promos-subsets", "category": "League Promos"},
  "GT League Promos": {"group": "promos-subsets", "category": "League Promos"},
  "GT Judge Promos": {"group": "promos-subsets", "category": "Judge Promos"},
  "Judge Promos": {"group": "promos-subsets", "category": "Judge Promos"},
  "GT Atari Promos": {"group": "promos-subsets", "category": "Atari Promos"},
  "Capsule Corp Power Pack 2": {"group": "promos-subsets", "category": "Capsule Corp Power Pack 2"},
  "Collectors Club": {"group": "promos-subsets", "category": "Collectors Club"},
  "Collectors Tin": {"group": "promos-subsets", "category": "Collectors Tin"},
  "Colossal Redemption": {"group": "promos-subsets", "category": "Colossal Redemption"},
  "FUNimation Video Promos": {"group": "promos-subsets", "category": "FUNimation Video Promos"},
  "Frieza Redemption": {"group": "promos-subsets", "category": "Frieza Redemption"},
  "Grand Kai Invitational": {"group": "promos-subsets", "category": "Grand Kai Invitational"},
  "Kraft": {"group": "promos-subsets", "category": "Kraft"},
  "Miscellaneous Z Promos": {"group": "promos-subsets", "category": "Miscellaneous Z Promos"},
  "Scoring Zone": {"group": "promos-subsets", "category": "Scoring Zone"},
  "Spring 2002 Redemption": {"group": "promos-subsets", "category": "Spring 2002 Redemption"},
  "Tapkar Redemption": {"group": "promos-subsets", "category": "Tapkar Redemption"},
  "Androids Redemption": {"group": "promos-subsets", "category": "Androids Redemption"},
  "Capsule Corp Power Pack 1": {"group": "promos-subsets", "category": "Capsule Corp Power Pack 1"}
};
const promoReleaseOrder = new Map(Object.keys(subsetCollections).map((name, index) => [name, index]));
// Main numbered checklists, including starter/Hi-Tech cards. Promos and
// alternate printings do not replace missing numbers or delay a set's cover.
const gtReleases = {
  'baby-saga': {cover:'baby-saga', cards:301, showAfterFirstCard:true, banner:'/assets/sets/baby-saga-logo.png?v=c940697397dc'},
  'super-17-saga': {cover:'super-17-saga', cards:154, showAfterFirstCard:true, banner:'/assets/sets/super-17-saga-logo.webp?v=d084cc77dc65'},
  'shadow-dragon-saga': {cover:'shadow-dragon-saga', cards:292, showAfterFirstCard:true},
  'lost-episodes-saga': {cover:'lost-episodes-saga', cards:154, showAfterFirstCard:true}
};
const gtReleaseOrder = new Map(Object.keys(gtReleases).map((slug, index) => [slug, index]));
function gtRelease(slug) {
  const name = slug.replace(/^(?:dragon-ball-)?gt-/, '')
    .replace(/^super-android-17-saga$/, 'super-17-saga')
    .replace(/^lost-episodes$/, 'lost-episodes-saga');
  return gtReleases[name];
}

function setDetails(name) {
  const slug = setSlug(name);
  // The release determines the series. A GT preview can belong to a Dragon Ball Z set.
  const release = gtRelease(slug);
  const gt = !!release || /^(?:dragon-ball-)?gt-/.test(slug);
  const cover = covers[slug] || (release ? `/assets/sets/${release.cover}-cover.webp?v=20261205-gt-covers` : '');
  return {
    name, slug, path:setPath(name), series:gt ? 'Dragon Ball GT' : 'Dragon Ball Z',
    gtBanner:release?.banner,
    image:logos[slug] || release?.banner || (release ? cover : ''),
    cover
  };
}

export function catalogSets(catalog) {
  const sets = new Map();
  const readyNumbers = new Map();
  for (const card of catalog) {
    if (!sets.has(card.set)) sets.set(card.set, {...setDetails(card.set), group:'saga', ...subsetCollections[card.set], count:0});
    const set = sets.get(card.set);
    set.count++;
    const release = gtRelease(set.slug);
    if (!release) continue;
    if (!readyNumbers.has(card.set)) readyNumbers.set(card.set, new Set());
    const number = Number(card.number);
    if (/^\d+$/.test(String(card.number)) && number >= 1 && number <= release.cards &&
        card.status === 'Ready' && card.image && card.downloadImage) {
      readyNumbers.get(card.set).add(number);
    }
    set.directoryReady = readyNumbers.get(card.set).size >= (release.showAfterFirstCard ? 1 : release.cards);
  }
  return [...sets.values()];
}
// Promotional Cards is a browsing collection. Original sets and card URLs
// remain stable so existing shared links and saved decks keep their identity.
export const PROMOTIONAL_SET = 'Promotional Cards';
export function promoCategory(card) {
  if (card.promoCategory) return card.promoCategory;
  if (card.subset === 'Villain Invasion') return card.subset;
  const subset = subsetCollections[card.set];
  if (subset?.group === 'promos-subsets') return subset.category || card.set;
  if (/^PR\d+$/i.test(card.number)) {
    const previewSet = card.subset?.match(/^(.+?) preview\b/i)?.[1];
    return `${previewSet || card.set} Previews`;
  }
  if (card.rarity === 'Promo' || /^P\d+$/i.test(card.number)) return `${card.set} Promos`;
  return '';
}
export const cardInSet = (card, set) => !set || (set === PROMOTIONAL_SET ? !!promoCategory(card) : card.set === set);
export function browserSets(catalog) {
  const sets = catalogSets(catalog).filter(set => set.group !== 'promos-subsets');
  // Keep the approved next-set banner available before its first card release.
  if (!sets.some(set => set.name === 'Fusion Saga')) {
    sets.push({...setDetails('Fusion Saga'), group:'saga', count:0, comingSoon:true});
  }
  const count = catalog.filter(card => promoCategory(card)).length;
  if (count) {
    sets.push({...setDetails(PROMOTIONAL_SET), group:'promotional', count});
  }
  // Keep Z's Promotional Cards after the Z sagas, then list GT releases in order.
  const order = set => set.series === 'Dragon Ball GT'
    ? 1 + (gtReleaseOrder.get(gtRelease(set.slug)?.cover) ?? gtReleaseOrder.size) : 0;
  return sets.sort((a, b) => order(a) - order(b));
}
export function comparePromoCategories(a, b) {
  // Show standalone releases in registry order, then saga categories alphabetically.
  const aOrder = promoReleaseOrder.get(a.set) ?? promoReleaseOrder.size;
  const bOrder = promoReleaseOrder.get(b.set) ?? promoReleaseOrder.size;
  return aOrder - bOrder || promoCategory(a).localeCompare(promoCategory(b));
}
// Printed set names can change while previously shared URLs remain in use.
function matchesSetSlug(slug, requested) {
  return slug === requested || (slug === 'androids-saga' && requested === 'android-saga');
}
export function cardFromPath(pathname, catalog) {
  const match = /^\/cards\/([^/]+)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    const set = decodeURIComponent(match[1]).toLowerCase();
    const number = numberSlug(decodeURIComponent(match[2]));
    return catalog.find(card => numberSlug(card.number) === number && matchesSetSlug(setSlug(card.set), set)) || null;
  } catch { return null; }
}

export function catalogRoute(pathname, catalog, search = '') {
  if (/^\/cards\/?$/.test(pathname) || pathname === '/cards/index.html') {
    // Retain bookmarked searches from before the set directory was introduced.
    const params = new URLSearchParams(search);
    if (['query','type','style','sort','page'].some(key => params.has(key))) return {kind:'all', path:'/cards/all/', set:''};
    return {kind:'directory', path:'/cards/', set:''};
  }
  if (/^\/cards\/all\/?$/i.test(pathname)) return {kind:'all', path:'/cards/all/', set:''};
  const card = cardFromPath(pathname, catalog);
  if (card) return {kind:'card', path:cardPath(card), card, set:card.set};
  const match = /^\/cards\/([^/.]+)\/?$/.exec(pathname);
  if (match) {
    try {
      const requested = decodeURIComponent(match[1]).toLowerCase();
      const set = [...browserSets(catalog), ...catalogSets(catalog)].find(set => matchesSetSlug(set.slug, requested));
      if (set) return {kind:'set', path:set.path, set:set.name};
    } catch { /* Malformed URLs become a useful not-found page. */ }
    return {kind:'missing'};
  }
  if (/^\/cards\/[^/]+\/[^/]+\/?$/.test(pathname)) return {kind:'missing'};
  return null;
}




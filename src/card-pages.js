import {cardTypeLabel} from '../public/cards/card-types.js';
import {catalog} from '../public/cards/catalog.js';
import {catalogSets, PROMOTIONAL_SET} from '../public/cards/card-links.js';
import {setDirectoryHTML} from '../public/cards/set-directory.js';

import {promoDirectory} from '../public/cards/promo-collections.js';

const promos=promoDirectory(catalog);
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export async function cardPage(request, assets) {
  const url = new URL(request.url);
  const route = promos.route(url.pathname, url.search);
  if (!route) return null;
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405, headers:{Allow:'GET, HEAD'}});
  if (route.path && url.pathname !== route.path) {
    url.pathname = route.path;
    return Response.redirect(url.href, 308);
  }
  const response = await assets.fetch(new Request(new URL('/cards/', url), {method:'GET'}));
  if (!response.ok) return response;
  let html = await response.text();
  const card = route.card;
  const sets = promos.sets;
  if (route.kind === 'directory') {
    html = html.replace('<div id="set-grid"></div>', `<div id="set-grid">${setDirectoryHTML(sets)}</div>`);
  } else {
    html = html.replace('id="set-directory"', 'id="set-directory" hidden');
    html = html.replace('id="card-browser" hidden', 'id="card-browser"');
    html = html.replace('id="cards-breadcrumbs" hidden', 'id="cards-breadcrumbs"');
    if (route.kind === 'all' && url.searchParams.has('query')) html = html.replace('id="search-options"', 'id="search-options" open');
  }
  const set = [...sets, ...catalogSets(catalog)].find(set => set.name === route.set);
  const selectedSet = set?.group === 'promos-subsets' ? promos.parentOf(set.name) : route.set;
  const title = card ? `${card.name} · ${card.set} #${card.number} | Dragon Ball OCG`
    : route.kind === 'missing' ? 'Cards not found | Dragon Ball OCG'
    : `${route.set || (route.kind === 'directory' ? 'Card sets' : 'All cards')} | Dragon Ball OCG`;
  html = html.replace(/<title>.*?<\/title>/, `<title>${escapeHTML(title)}</title>`);
  html = html.replace('<select id="set"><option value="">All sets</option></select>', `<select id="set"><option value=""${!set?' selected':''}>All sets</option>${sets.map(item => `<option value="${escapeHTML(item.name)}"${item.name===selectedSet?' selected':''}>${escapeHTML(item.name)}</option>`).join('')}</select>`);
  if (set?.slug === 'saiyan-saga') {
    html = html.replace(/(<img id="collection-logo" [^>]*?) hidden>/, '$1>');
  }
  if (set?.gtBanner) {
    html = html.replace('id="collection-logo-gt" alt="" hidden', `id="collection-logo-gt" alt="${escapeHTML(set.name)}" src="${escapeHTML(set.gtBanner)}"`);
  }
  if (set) {
    html = html.replace('id="cards-breadcrumbs" hidden', 'id="cards-breadcrumbs"');
    html = html.replace('id="breadcrumb-current" aria-current="page">All cards', `id="breadcrumb-current" aria-current="page">${escapeHTML(route.set)}`);
  }
  if (route.kind !== 'missing') {
    const canonical = new URL(route.path, url).href;
    const description = card ? `${card.name}, card #${card.number} from ${card.set}. ${cardTypeLabel(card.type)} · ${card.style}. View and download this Dragon Ball OCG card.`
      : set?.name === PROMOTIONAL_SET ? `Browse ${set.count} promotional cards by category, including Movie 7, in the Dragon Ball OCG card database.`
      : set?.group === 'promotional' ? `Browse ${set.count} Dragon Ball GT promotional cards by category in the Dragon Ball OCG card database.`
      : set?.comingSoon ? `${set.name} cards are coming soon to the Dragon Ball OCG card database.`
      : set ? `Browse ${set.count} ${set.name} cards in the Dragon Ball OCG card database.` : 'Browse Dragon Ball OCG sets and cards, view artwork, and download cards.';
    const image = new URL(card?.image || set?.image || '/assets/dragon-ball-online-logo.webp', url).href;
    html = html.replace('</head>', `<link rel="canonical" href="${escapeHTML(canonical)}"><meta name="description" content="${escapeHTML(description)}"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHTML(title)}"><meta property="og:description" content="${escapeHTML(description)}"><meta property="og:url" content="${escapeHTML(canonical)}"><meta property="og:image" content="${escapeHTML(image)}"><meta property="og:image:alt" content="${escapeHTML(card?.name || route.set || 'Dragon Ball OCG')}"><meta name="twitter:card" content="summary_large_image"></head>`);
  } else {
    html = html.replace('</head>', '<meta name="robots" content="noindex"></head>');
    html = html.replace('id="card-link-error" hidden', 'id="card-link-error"');
  }
  const headers = new Headers(response.headers);
  for (const key of ['etag', 'content-length', 'content-encoding', 'last-modified']) headers.delete(key);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=60');
  return new Response(request.method === 'HEAD' ? null : html, {status:route.kind==='missing'?404:200, headers});
}


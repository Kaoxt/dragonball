// Current website theme is permanent. Keep the v2 base selector for shared CSS.
const root = document.documentElement;
root.dataset.siteDesign = 'v2';
root.dataset.siteVariant = 'v3';
// Ignore old links and remove the obsolete preference without touching card-art settings.
try { localStorage.removeItem('dragon:alternate-design'); } catch {}
try {
  const target = new URL(location.href);
  if (target.searchParams.has('design')) {
    target.searchParams.delete('design');
    history.replaceState(history.state, '', target);
  }
} catch {}
// Also support pages that still have an older cached HTML shell.
if (!document.querySelector('link[href^="/news-theme.css"]')) {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/news-theme.css?v=20261210-life-ink';
  document.head.append(stylesheet);
}
for (const image of document.querySelectorAll('h1.page-wordmark > img')) {
  const title = image.alt.toLowerCase();
  if (['arena', 'cards', 'circuit', 'decks', 'email', 'rules'].includes(title)) {
    image.src = '/assets/news/alternate/headings/' + title + '.svg';
    image.removeAttribute('width');
    image.removeAttribute('height');
  }
}
const cards = document.querySelector('#site-navigation > a[aria-label="Cards"]');
if (cards && !document.querySelector('#site-navigation > a[aria-label="Circuit"]')) {
  const circuit = document.createElement('a');
  circuit.href = '/circuit/';
  circuit.setAttribute('aria-label', 'Circuit');
  if (location.pathname.replace(/\/$/, '') === '/circuit') circuit.setAttribute('aria-current', 'page');
  const wordmark = document.createElement('img');
  wordmark.className = 'nav-wordmark';
  wordmark.src = '/assets/news/alternate/navigation/circuit.svg';
  wordmark.alt = '';
  circuit.append(wordmark);
  cards.after(circuit);
}
for (const image of document.querySelectorAll('#site-navigation > a > img.nav-wordmark')) {
  const label = image.parentElement.getAttribute('aria-label')?.toLowerCase();
  if (['news', 'arena', 'cards', 'decks', 'forums', 'rules'].includes(label)) {
    image.src = '/assets/news/alternate/navigation/' + label + '.svg?v=mplus-black';
  }
}
// A single section owns the selected underline. Account/admin pages have none.
const path = location.pathname.replace(/\/$/, '') || '/';
const section = path === '/' ? 'News' : ({
  arena:'Arena', play:'Arena', cards:'Cards', 'foil-test':'Cards',
  circuit:'Circuit', decks:'Decks', forums:'Forums', rulebook:'Rules'
})[path.split('/')[1]];
for (const link of document.querySelectorAll('#site-navigation > a:has(.nav-wordmark)')) {
  if (link.getAttribute('aria-label') === section) link.setAttribute('aria-current', 'page');
  else link.removeAttribute('aria-current');
}
window.dispatchEvent(new Event('dragon:design-change'));

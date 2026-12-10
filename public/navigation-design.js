const root = document.documentElement;

// Saved preferences and legacy links now lead to the permanent theme.
try { localStorage.removeItem('dragon:alternate-design'); } catch {}
const address = new URL(location.href);
if (address.searchParams.has('design')) {
  address.searchParams.delete('design');
  history.replaceState(history.state, '', address);
}

// Cached pages from before the migration still need the stylesheet and wordmarks.
if (!root.dataset.siteVariant) {
  root.dataset.siteVariant = 'v3';
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/news-theme.css?v=20261210-current-only';
  document.head.append(stylesheet);
  for (const image of document.querySelectorAll('h1.page-wordmark > img')) {
    const title = image.alt.toLowerCase();
    if (['arena', 'cards', 'circuit', 'decks', 'email', 'rules'].includes(title)) {
      image.src = '/assets/news/alternate/headings/' + title + '.svg';
      image.removeAttribute('width');
      image.removeAttribute('height');
    }
  }
  const cards = document.querySelector('#site-navigation > a[aria-label="Cards"]');
  if (cards) {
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
}

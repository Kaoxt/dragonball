// Both themes use the shared v2 surfaces. Only an explicit choice enables the alternate layer.
const root = document.documentElement;
root.dataset.siteDesign = 'v2';
const url = new URL(location.href);
const requested = url.searchParams.get('design');
const preferenceKey = 'dragon:alternate-design';
let alternate = requested === 'v3';
let storageAvailable = true;
try {
  if (requested === 'v2' || requested === 'v1') localStorage.removeItem(preferenceKey);
  else if (alternate) localStorage.setItem(preferenceKey, 'v3');
  else alternate = localStorage.getItem(preferenceKey) === 'v3';
} catch { storageAvailable = false; }

if (alternate) {
  root.dataset.siteVariant = 'v3';
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/news-theme.css?v=20261210-soft-halftone-2';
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

function designLink(design, label) {
  const link = document.createElement('a');
  const target = new URL(location.href);
  target.searchParams.set('design', design);
  link.href = target.href;
  link.textContent = label;
  if (design === (alternate ? 'v3' : 'v2')) link.setAttribute('aria-current', 'true');
  return link;
}

const footer = document.querySelector('.site-footer');
if (footer) {
  const picker = document.createElement('nav');
  picker.className = 'site-theme-picker';
  picker.setAttribute('aria-label', 'Site theme');
  picker.append(designLink('v2', 'Current Theme'), designLink('v3', 'Alternate Theme'));
  footer.append(picker);
  window.addEventListener('hashchange', () => {
    for (const link of picker.querySelectorAll('a')) link.hash = location.hash;
  });
}

// Keep the selection on ordinary page links when browser storage is blocked.
if (alternate && !storageAvailable) {
  function carryTheme(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || link.getAttribute('href').startsWith('#')) return;
    const target = new URL(link.href, location.href);
    if (target.origin === location.origin && !target.pathname.startsWith('/api/') && !target.searchParams.has('design')) {
      target.searchParams.set('design', 'v3');
      link.href = target.href;
    }
  }
  document.addEventListener('click', carryTheme, true);
  document.addEventListener('auxclick', carryTheme, true);
}
window.dispatchEvent(new Event('dragon:design-change'));

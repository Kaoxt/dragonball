// The current theme layers its artwork and layout on the shared v2 surfaces.
const root = document.documentElement;
root.dataset.siteDesign = 'v2';
const requested = new URL(location.href).searchParams.get('design');
const preferenceKey = 'dragon:alternate-design';
let design = requested === 'v1' ? 'v2' : requested;
let storageAvailable = true;
try {
  if (design === 'v2' || design === 'v3') localStorage.setItem(preferenceKey, design);
  else design = localStorage.getItem(preferenceKey);
} catch { storageAvailable = false; }
const currentTheme = design !== 'v2';

if (currentTheme) {
  root.dataset.siteVariant = 'v3';
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = '/news-theme.css?v=20261210-current-theme';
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
  if (design === (currentTheme ? 'v3' : 'v2')) link.setAttribute('aria-current', 'true');
  return link;
}

const footer = document.querySelector('.site-footer');
if (footer) {
  const picker = document.createElement('nav');
  picker.className = 'site-theme-picker';
  picker.setAttribute('aria-label', 'Site theme');
  picker.append(designLink('v3', 'Current Theme'), designLink('v2', 'Classic Theme'));
  footer.append(picker);
  window.addEventListener('hashchange', () => {
    for (const link of picker.querySelectorAll('a')) link.hash = location.hash;
  });
}

// Keep the selection on ordinary page links when browser storage is blocked.
if (!currentTheme && !storageAvailable) {
  function carryTheme(event) {
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || link.getAttribute('href').startsWith('#')) return;
    const target = new URL(link.href, location.href);
    if (target.origin === location.origin && !target.pathname.startsWith('/api/') && !target.searchParams.has('design')) {
      target.searchParams.set('design', 'v2');
      link.href = target.href;
    }
  }
  document.addEventListener('click', carryTheme, true);
  document.addEventListener('auxclick', carryTheme, true);
}
window.dispatchEvent(new Event('dragon:design-change'));

// Match the page's module URLs so initialization reuses its motion controller.
import {setupCardMotion} from '../card-motion.js?v=20261210-reviewed-foil';
import {finishForImage} from '../card-surface.js?v=20261210-reviewed-foil';
import {finishDownload} from './finish-download.js?v=20261205-baby-foil-exports';
import {createFinishPreference} from './finish-preference.js?v=20261103';

const controls = document.getElementById('card-finish-controls');
const image = document.getElementById('detail-image');
const stage = image.closest('[data-card-motion]');
const motion = setupCardMotion(stage);
const buttons = [...controls.querySelectorAll('button[data-finish]')];
const status = document.getElementById('card-finish-status');
let storage;
let selectedFinish = 'regular';
function syncCardFinish() {
  const source = image.getAttribute('src');
  const card = finishForImage(source, location.origin, {includePrinted: true});
  controls.hidden = !card;
  if (!card?.foilDownloadImage) return;
  if (card.foilImage && (source === card.image || source === card.foilImage) && !card.image.startsWith('/api/')) {
    const front = selectedFinish === 'foil' ? card.foilImage : card.image;
    if (source !== front) image.setAttribute('src', front);
  }
  const choice = finishDownload(card, selectedFinish);
  const download = document.getElementById('download');
  download.href = choice.href;
  download.download = choice.filename;
}
try {storage = localStorage;} catch {}
const preference = createFinishPreference({
  request: (...args) => fetch(...args), storage,
  onChange({finish, ready, saving, error}) {
    motion.surface.setFinish(finish);
    selectedFinish = finish;
    syncCardFinish();
    controls.setAttribute('aria-busy', String(!ready || saving));
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(ready && button.dataset.finish === finish));
      button.disabled = !ready || saving;
    }
    status.textContent = error;
    status.hidden = !error;
  }
});
for (const button of buttons) button.addEventListener('click', () => preference.choose(button.dataset.finish));
new MutationObserver(syncCardFinish).observe(image, {attributes: true, attributeFilter: ['src']});
image.addEventListener('load', syncCardFinish);
image.addEventListener('error', () => {controls.hidden = true;});
window.addEventListener('dragon:auth-signed-in', preference.resetAccount);
window.addEventListener('dragon:auth-signed-out', preference.resetAccount);
window.addEventListener('focus', preference.load);
window.addEventListener('pageshow', event => {if (event.persisted) preference.resetAccount();});
syncCardFinish();
preference.load();

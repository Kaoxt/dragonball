// Match the page's module URLs so initialization reuses its motion controller.
import {setupCardMotion} from '../card-motion.js?v=20261214-silver-foil';
import {finishForImage} from '../card-surface.js?v=20261214-silver-foil';
import {silverDownload} from '../live-card-foil.js';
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
}
const download = document.getElementById('download');
let downloading = false;
download.addEventListener('click', async event => {
  if (selectedFinish !== 'foil') return;
  const card = finishForImage(image.getAttribute('src'), location.origin, {includePrinted:true});
  if (!card) return;
  event.preventDefault();
  if (downloading) return;
  downloading = true;
  download.setAttribute('aria-busy','true');
  try {
    const blob = await silverDownload(card,...motion.surface.angle());
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href=url; link.download=card.id+'-foil.png'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch {
    status.textContent='Unable to download the foil image. Please try again.';
    status.hidden=false;
  } finally {
    downloading=false;
    download.removeAttribute('aria-busy');
  }
});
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

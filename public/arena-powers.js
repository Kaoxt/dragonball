import {renderDrawOrder} from './arena-draw-order.js?v=20261228-regional-deck';
import {isLandscapeCard} from './cards/card-view.js';
const $ = id => document.getElementById(id);
export function setupTablePowerChoices(send, switchSeat, imageFor) {
  const panel = document.createElement('section');
  panel.id = 'power-response';
  panel.className = 'arena-power-response';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  const mat = document.querySelector('.shared-playmat');
  mat.before(panel);
  let discard = null;
  function markHand() {
    for (const card of document.querySelectorAll('#hand [data-card]')) {
      if (discard) {
        card.setAttribute('aria-pressed', String(selected.has(card.dataset.card)));
        card.setAttribute('aria-keyshortcuts', 'Shift+Enter');
        card.setAttribute('aria-description', 'Enter to view. Shift+Enter to add or remove this discard.');
      } else if (card.hasAttribute('aria-pressed')) {
        card.removeAttribute('aria-pressed');
        card.removeAttribute('aria-keyshortcuts');
        card.removeAttribute('aria-description');
      }
    }
  }
  function selectDiscard(value, fromDrop = false) {
    if (!discard?.eligible.has(value)) return;
    if (selected.has(value)) {
      if (fromDrop) return;
      selected.delete(value);
    } else if (discard.max === 1) {
      selected.clear();
      selected.add(value);
    } else if (selected.size < discard.max) selected.add(value);
    else return;
    discard.refresh(selected.has(value));
    markHand();
  }
  let currentId = null,
    selected = new Set(),
    query = '',
    lastView = '';
  function render(game, seat, practice) {
    const power = game?.pendingPower;
    const ownDiscard = power?.sourceName === 'Discard Step' && power.sourceType === 'hand' && power.chooser === seat;
    if (ownDiscard && panel.parentElement !== mat) mat.append(panel);
    if (!ownDiscard && panel.parentElement === mat) mat.before(panel);
    panel.classList.toggle('arena-power-response', !ownDiscard);
    panel.classList.toggle('arena-play-target', Boolean(ownDiscard));
    panel.classList.toggle('discard-target', Boolean(ownDiscard));
    if (!ownDiscard && discard) { discard = null; markHand(); }
    mat.inert = !!power?.drawOrder;
    panel.classList.toggle('draw-order-panel',!!power?.drawOrder);
    panel.hidden = !power;
    if (!power) {
      panel.replaceChildren();
      currentId = null;
      lastView = '';
      return;
    }
    if (currentId !== power.id) {
      currentId = power.id;
      selected = new Set();
      query = '';
      lastView = '';
    }
    const key = JSON.stringify([power, seat, practice]);
    if (key === lastView) return;
    lastView = key;
    panel.replaceChildren();
    const title = document.createElement('h3'),
      description = document.createElement('p');
    title.textContent = power.sourceName;
    description.textContent = power.prompt;
    panel.append(title, description);
    if (power.chooser !== seat) {
      if (practice) {
        const button = document.createElement('button');
        button.textContent = 'Switch to ' + game.players[power.chooser].name;
        button.onclick = switchSeat;
        panel.append(button);
      }
      return;
    }
    const options = power.options || [],
      id = power.id,
      answer = values => send({
        type: 'powerChoice',
        id,
        values
      });
    if (power.drawOrder) {
      renderDrawOrder(panel,options,answer,imageFor);
      return;
    }
    if (ownDiscard) {
      const icon = $('arena-play-target').querySelector('svg').cloneNode(true);
      const label = document.createElement('strong');
      label.textContent = 'Discard Here';
      const hint = document.createElement('small');
      hint.textContent = 'Tap a card in this box to remove it.';
      label.append(hint);
      description.textContent = 'Drag ' + power.max + (power.max === 1 ? ' card' : ' cards') + ' here. Tap a card in hand to view it.';
      const preview = document.createElement('ul');
      preview.className = 'discard-preview';
      preview.setAttribute('aria-label', 'Cards selected for discard');
      const footer = document.createElement('div');
      footer.className = 'discard-footer';
      const status = document.createElement('small');
      const confirm = document.createElement('button');
      confirm.type = 'submit'; confirm.textContent = 'Confirm Discard';
      confirm.onclick = () => { if (!confirm.disabled) answer([...selected]); };
      const eligible = new Map(options.filter(o => !o.disabled).map(o => [o.value, o]));
      for (const value of selected) if (!eligible.has(value)) selected.delete(value);
      function refresh(revealLatest = false) {
        const items = [];
        for (const value of selected) {
          const option = eligible.get(value);
          const item = document.createElement('li');
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.setAttribute('aria-label', 'Remove ' + option.label + ' from discard selection');
          remove.onclick = () => {
            if (discard?.id === id && selected.has(value)) selectDiscard(value);
          };
          item.append(remove);
          const src = option.card && imageFor(option.card);
          if (src) {
            const img = document.createElement('img');
            img.alt = option.label;
            img.onerror = () => { remove.textContent = option.label; };
            if (isLandscapeCard(option.card)) img.classList.add('arena-landscape-thumb');
            img.src = src;
            remove.append(img);
          } else remove.textContent = option.label;
          items.push(item);
        }
        preview.replaceChildren(...items);
        preview.hidden = selected.size === 0;
        hint.hidden = selected.size === 0;
        if (revealLatest) preview.scrollLeft = preview.scrollWidth;
        status.textContent = selected.size + ' of ' + power.max + ' selected';
        confirm.disabled = selected.size !== power.max;
      }
      discard = {id, max: power.max, eligible, refresh};
      footer.append(status, confirm);
      panel.replaceChildren(icon, label, description, preview, footer);
      refresh();
      markHand();
      return;
    }
    // Clearing a search can push the submit button back below a phone's viewport.
    function revealPanel() {
      requestAnimationFrame(() => {
        if (id === currentId && key === lastView) panel.scrollIntoView({block:'nearest'});
      });
    }
    revealPanel();
    if (options.length <= 3 && options.every(o => !o.card) && power.min === 1 && power.max === 1) {
      const row = document.createElement('div');
      row.className = 'toolbar';
      for (const o of options) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = o.label;
        b.onclick = () => answer([o.value]);
        row.append(b);
      }
      panel.append(row);
      return;
    }
    const form = document.createElement('form'),
      list = document.createElement('div'),
      status = document.createElement('p'),
      button = document.createElement('button');
    list.className = 'arena-power-options';
    status.className = 'fine';
    button.type = 'submit';
    button.className = 'primary';
    button.textContent = power.min === 0 ? 'Continue' : 'Confirm Choice';
    // Allow the player to uncheck even a single optional card before skipping.
    const radio = power.min === 1 && power.max === 1;
    const byValue = new Map(options.map(option => [option.value, option]));
    const update = () => {
      const order = [...selected];
      const names = power.distinctNames && new Set(order.map(value => byValue.get(value).label));
      const full = selected.size >= power.max;
      button.disabled = selected.size < power.min || selected.size > power.max || (names && names.size !== selected.size);
      if (power.shuffle) button.textContent = power.min === 0 && !selected.size ? 'Skip' : 'Shuffle';
      // Keep checked cards editable. Search may hide some of the selection.
      for (const input of list.querySelectorAll('input')) {
        const option = byValue.get(input.value);
        input.disabled = !!option.disabled || (!radio && !input.checked && (full || names && names.has(option.label)));
        if (power.ordered) {
          const rank = order.indexOf(input.value);
          input.parentElement.querySelector('[data-order]').textContent = rank < 0 ? '' : (rank+1)+'. ';
        }
      }
      status.hidden=power.max===0;
      const limit = power.min === power.max ? power.max : power.min + '–' + power.max;
      status.textContent = selected.size + ' selected · Choose ' + limit;
    };
    const paint = () => {
      const filtered = options.filter(o => o.label.toLocaleLowerCase().includes(query));
      list.replaceChildren();
      for (const o of filtered.slice(0, 100)) {
        const label = document.createElement('label'),
          input = document.createElement('input'),
          text = document.createElement('span');
        input.type = radio ? 'radio' : 'checkbox';
        input.name = 'power-choice';
        input.value = o.value;
        input.checked = selected.has(o.value);
        input.onchange = () => {
          if (radio) selected.clear();
          if (input.checked) selected.add(o.value);
          else selected.delete(o.value);
          update();
        };
        text.textContent = o.label;
        if(power.ordered){
          const rank=document.createElement('strong');
          rank.dataset.order='';
          text.prepend(rank);
        }
        if(power.max!==0)label.append(input);
        if (o.card) {
          const img = document.createElement('img');
          img.alt = '';
          img.loading = 'lazy';
          if (isLandscapeCard(o.card)) img.classList.add('arena-landscape-thumb');
          img.src = imageFor(o.card);
          label.append(img);
        }
        label.append(text);
        list.append(label);
      }
      if (filtered.length > 100) {
        const more = document.createElement('p');
        more.textContent = 'Type more of the card name to narrow the list.';
        list.append(more);
      }
    };
    if (options.length > 8) {
      const search = document.createElement('input');
      search.type = 'search';
      search.placeholder = 'Find a card';
      search.setAttribute('aria-label', 'Find a card for this power');
      search.value = query;
      search.oninput = () => {
        query = search.value.toLocaleLowerCase();
        paint();
        update();
        revealPanel();
      };
      form.append(search);
    }
    form.onsubmit = e => {
      e.preventDefault();
      if (!button.disabled) answer([...selected]);
    };
    form.append(list, status, button);
    panel.append(form);
    paint();
    update();
  }
  return {render, markHand, selectDiscard, discardId: () => discard?.id};
}

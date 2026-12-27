// The server supplies only the top cards to their owner. Move them locally
// until the player confirms the complete permutation in one action.
export function renderDrawOrder(panel, options, answer, imageFor) {
  const order = [...options];
  let selected = -1;
  const description = panel.querySelector('p');
  const layout = document.createElement('div');
  layout.className = 'draw-order';
  const footer = document.createElement('div');
  footer.className = 'draw-order-actions';
  function button(label, click) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.onclick = click;
    return el;
  }
  const reset = button('Reset', () => {
    order.splice(0, order.length, ...options);
    selected = -1;
    refresh();
  });
  const preview = button('View card', () => {
    const option = order[selected];
    if (!option) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'draw-card-preview';
    dialog.setAttribute('aria-label', option.label);
    const img = document.createElement('img');
    img.alt = option.label;
    img.src = imageFor(option.card);
    dialog.append(img, button('Close', () => dialog.close()));
    dialog.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    panel.append(dialog);
    dialog.showModal();
  });
  const confirm = button('Draw ' + Math.min(3,order.length), () => answer(order.map(o => o.value)));
  confirm.type = 'submit';
  footer.append(reset, preview, confirm);
  panel.append(layout, footer);
  const tiles = [];
  for (let i=0; i<order.length; i++) {
    if (i%3 === 0) {
      const group = document.createElement('div');
      const heading = document.createElement('strong');
      heading.textContent = i===0 ? 'Draw now' : 'Keep on top';
      group.append(heading);
      layout.append(group);
    }
    const tile = button('', () => {
      if (selected < 0) selected = i;
      else {
        [order[selected],order[i]] = [order[i],order[selected]];
        selected = -1;
      }
      refresh();
    });
    const img = document.createElement('img');
    const position = document.createElement('b');
    position.textContent = i+1;
    tile.append(img,document.createElement('span'),position);
    layout.lastElementChild.append(tile);
    tiles.push(tile);
  }
  function refresh() {
    description.textContent = selected<0 ? 'Choose two cards to swap their positions.' :
      order[selected].label + ' · Tap another card to swap.';
    preview.disabled = selected<0;
    reset.disabled = order.every((o,i) => o===options[i]);
    tiles.forEach((tile,i) => {
      const option = order[i], img = tile.firstElementChild;
      tile.setAttribute('aria-pressed',String(selected===i));
      tile.setAttribute('aria-label', (i+1) + '. ' + option.label + (i<3?' · Draw':' · Keep on top'));
      img.nextElementSibling.textContent = option.label;
      img.hidden = false;
      img.alt = option.label;
      img.src = imageFor(option.card);
    });
  }
  refresh();
  tiles[0]?.focus({preventScroll:true});
}

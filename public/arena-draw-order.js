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
  let drag = null, suppressClick = false;
  function swap(from, to) {
    [order[from], order[to]] = [order[to], order[from]];
    selected = -1;
    refresh();
  }
  function dropIndex(event) {
    return tiles.indexOf(document.elementFromPoint(event.clientX,event.clientY)?.closest('button'));
  }
  function endDrag(event, drop = false) {
    if (!drag || (event.pointerId != null && drag.id !== event.pointerId)) return;
    const {from,ghost,id} = drag;
    drag = null;
    const tile = tiles[from];
    if (tile.hasPointerCapture(id)) tile.releasePointerCapture(id);
    if (!ghost) return;
    ghost.remove();
    tile.classList.remove('draw-drag-source');
    for (const other of tiles) other.classList.remove('draw-drop-target');
    if (!drop) return;
    const to = dropIndex(event);
    if (to < 0 || to === from) return;
    swap(from,to);
    tiles[to].focus({preventScroll:true});
  }
  function enableDrag(tile, from) {
    tile.onpointerdown = event => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      if (tiles.length < 2) return;
      tile.setPointerCapture(event.pointerId);
      drag = {from,id:event.pointerId,x:event.clientX,y:event.clientY,rect:tile.getBoundingClientRect()};
    };
    tile.onpointermove = event => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
      if (!drag.ghost) {
        if (Math.hypot(dx,dy) < 7) return;
        suppressClick = true;
        const ghost = document.createElement('div');
        ghost.className = 'draw-drag-card';
        ghost.setAttribute('aria-hidden','true');
        ghost.style.width = drag.rect.width+'px';
        ghost.style.height = drag.rect.height+'px';
        const img = tile.firstElementChild;
        if (img.hidden) ghost.textContent = order[from].label;
        else ghost.append(img.cloneNode());
        // Keep the floating copy inside this private prompt so a new game
        // state removes it along with the tiles, even during a drag.
        panel.append(ghost);
        drag.ghost = ghost;
        tile.classList.add('draw-drag-source');
      }
      drag.ghost.style.transform = 'translate3d('+(drag.rect.left+dx)+'px,'+(drag.rect.top+dy)+'px,0)';
      const to = dropIndex(event);
      tiles.forEach((other,i)=>other.classList.toggle('draw-drop-target',i===to && to!==from));
    };
    tile.onpointerup = event => endDrag(event,true);
    tile.onpointercancel = tile.onlostpointercapture = event => endDrag(event);
    tile.onkeydown = event => { if (event.key === 'Escape') endDrag(event); };
    tile.oncontextmenu = event => event.preventDefault();
  }
  for (let i=0; i<order.length; i++) {
    if (i%3 === 0) {
      const group = document.createElement('div');
      const heading = document.createElement('strong');
      heading.textContent = i===0 ? 'Draw now' : 'Keep on top';
      group.append(heading);
      layout.append(group);
    }
    const tile = button('', event => {
      // Pointer capture sends a click to the source after pointerup.
      // Keyboard activation still works immediately after a drop.
      if (drag || (suppressClick && event.detail)) return;
      if (selected >= 0) return swap(selected,i);
      selected = i;
      refresh();
    });
    enableDrag(tile,i);
    const img = document.createElement('img');
    img.draggable = false;
    img.onerror = () => { img.hidden = true; };
    const position = document.createElement('b');
    position.textContent = i+1;
    tile.append(img,document.createElement('span'),position);
    layout.lastElementChild.append(tile);
    tiles.push(tile);
  }
  function refresh() {
    description.textContent = order.length < 2 ? 'Select the card to view it before drawing.' :
      selected<0 ? 'Drag one card onto another to swap them, or tap two cards.' :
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

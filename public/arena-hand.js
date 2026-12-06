export function setupArenaHand(hand) {
  let slots = [], stride = 0, width = 0, cardWidth = 0, centerIndex = 0, frame = 0, previewIndex = -1, lastMarkup;

  function position() {
    if (hand.clientWidth !== width) return centerIndex;
    return stride ? Math.max(0, Math.min(slots.length - 1, hand.scrollLeft / stride)) : 0;
  }

  function paint() {
    frame = 0;
    const center = position();
    centerIndex = Math.round(center);
    const peak = previewIndex < 0 ? center : previewIndex;
    const furthestCenter = Math.max(center, slots.length - 1 - center) * stride;
    hand.toggleAttribute('data-hand-fits', slots.length > 0 && furthestCenter + cardWidth / 2 <= width / 2 + 1);
    for (let i = 0; i < slots.length; i++) {
      const distance = Math.max(-2.6, Math.min(2.6, i - center));
      const lift = Math.max(0, 1 - Math.abs(i - peak));
      const slot = slots[i];
      const turn = (distance * 5 * (1 - lift)).toFixed(2);
      const y = (Math.abs(distance) * 3.5 - lift * 4).toFixed(2);
      slot.firstElementChild.style.transform = `translateY(${y}px) rotate(${turn}deg) scale(${(1 + .16 * lift).toFixed(3)})`;
      slot.style.zIndex = String(100 + Math.round(lift * 100) - Math.min(99, Math.round(Math.abs(i - center) * 8)));
    }
  }

  function schedulePaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paintNow() {
    if (frame) cancelAnimationFrame(frame);
    paint();
  }

  function preview(index) {
    if (previewIndex === index) return;
    previewIndex = index;
    // A finger only changes slots at a card boundary. Show that change in
    // the input event, even when Firefox throttles animation frames on touch.
    paintNow();
  }

  function previewAt(clientX) {
    // A touch stays targeted at its starting card. Use the centers of the
    // unscaled slots so raising a card cannot change which slot is hit next.
    const offset = clientX - hand.getBoundingClientRect().left - hand.clientLeft - width / 2;
    const index = stride ? Math.round(position() + offset / stride) : 0;
    preview(Math.min(slots.length - 1, Math.max(0, index)));
  }

  function centerOn(index) {
    centerIndex = index;
    previewIndex = -1;
    hand.scrollLeft = index * stride;
    schedulePaint();
  }

  function measure(index) {
    width = hand.clientWidth;
    const first = slots[0]?.getBoundingClientRect();
    cardWidth = first?.width || 0;
    stride = slots.length > 1 ? slots[1].getBoundingClientRect().left - first.left : 0;
    centerOn(index);
  }

  new ResizeObserver(() => {
    if (hand.clientWidth && width !== hand.clientWidth) measure(centerIndex);
  }).observe(hand);

  hand.addEventListener('scroll', () => { previewIndex = -1; schedulePaint(); }, {passive: true});
  hand.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || event.buttons) return;
    if (event.target.closest('.hand-slot')) previewAt(event.clientX);
    else preview(-1);
  });
  hand.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') preview(-1);
  });
  hand.addEventListener('wheel', event => {
    if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || !stride) return;
    if (event.deltaMode === 0 && Math.abs(event.deltaY) < 24) return;
    const target = Math.round(position()) + Math.sign(event.deltaY);
    if (target < 0 || target >= slots.length) return;
    event.preventDefault();
    centerOn(target);
  }, {passive: false});

  hand.addEventListener('keydown', event => {
    const index = slots.indexOf(event.target.closest('.hand-slot'));
    if (index < 0) return;
    const to = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: slots.length - 1}[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const target = Math.max(0, Math.min(slots.length - 1, to));
    slots[target].firstElementChild.focus({preventScroll: true});
    centerOn(target);
  });
  hand.addEventListener('focusin', event => {
    if (!event.target.matches('button:focus-visible')) return;
    const index = slots.indexOf(event.target.closest('.hand-slot'));
    if (index >= 0) centerOn(index);
  });

  function render(cards, owner, cardHTML) {
    const markup = cards.map(card => '<div class="hand-slot">' + cardHTML(card, owner, 'hand') + '</div>').join('')
      || '<p class="empty">No opening hand. Draw three when the game reaches your Draw Step.</p>';
    const sameSeat = hand.dataset.owner === String(owner);
    if (sameSeat && markup === lastMarkup) return;
    const index = Math.round(position());
    const anchor = sameSeat && slots[index]?.firstElementChild.dataset.card;
    const focused = sameSeat && hand.contains(document.activeElement) && document.activeElement.dataset.card;
    hand.dataset.owner = owner;
    lastMarkup = markup;
    hand.innerHTML = markup;
    slots = Array.from(hand.querySelectorAll('.hand-slot'));
    const found = anchor ? slots.findIndex(slot => slot.firstElementChild.dataset.card === anchor) : -1;
    const fallback = anchor ? Math.min(index, slots.length - 1) : Math.floor(slots.length / 2);
    measure(found < 0 ? Math.max(0, fallback) : found);
    if (focused && slots.length) {
      const button = slots.find(slot => slot.firstElementChild.dataset.card === focused)?.firstElementChild;
      (button || slots[Math.min(index, slots.length - 1)].firstElementChild).focus({preventScroll: true});
    }
    // Set the fan geometry before the draw effect measures its landing card.
    paintNow();
  }

  return {render, previewAt, previewCard: card => preview(slots.indexOf(card.parentElement)), clearPreview: () => preview(-1)};
}

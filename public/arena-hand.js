export function setupArenaHand(hand, navigation) {
  const previous = navigation.querySelector('#hand-previous');
  const next = navigation.querySelector('#hand-next');
  let slots = [], stride = 0, width = 0, centerIndex = 0, frame = 0, hovered = -1, lastMarkup;

  function position() {
    if (hand.clientWidth !== width) return centerIndex;
    return stride ? Math.max(0, Math.min(slots.length - 1, hand.scrollLeft / stride)) : 0;
  }

  function paint() {
    frame = 0;
    const center = position();
    centerIndex = Math.round(center);
    const peak = hovered < 0 ? center : hovered;
    for (let i = 0; i < slots.length; i++) {
      const distance = Math.max(-2.6, Math.min(2.6, i - center));
      const lift = Math.max(0, 1 - Math.abs(i - peak));
      const slot = slots[i];
      slot.style.setProperty('--fan-turn', (distance * 5 * (1 - lift)).toFixed(2) + 'deg');
      slot.style.setProperty('--fan-y', (Math.abs(distance) * 3.5 - lift * 4).toFixed(2) + 'px');
      slot.style.setProperty('--fan-scale', (1 + .16 * lift).toFixed(3));
      slot.style.zIndex = String(100 + Math.round(lift * 100) - Math.min(99, Math.round(Math.abs(i - center) * 8)));
    }
    previous.disabled = center < .01;
    next.disabled = !slots.length || center >= slots.length - 1.01;
  }

  function schedulePaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function centerOn(index) {
    centerIndex = index;
    hovered = -1;
    hand.scrollLeft = index * stride;
    schedulePaint();
  }

  function measure(index) {
    width = hand.clientWidth;
    stride = slots.length > 1 ? (hand.scrollWidth - width) / (slots.length - 1) : 0;
    centerOn(index);
  }

  new ResizeObserver(() => {
    if (hand.clientWidth && width !== hand.clientWidth) measure(centerIndex);
  }).observe(hand);

  hand.addEventListener('scroll', () => { hovered = -1; schedulePaint(); }, {passive: true});
  hand.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    const index = slots.indexOf(event.target.closest('.hand-slot'));
    if (hovered !== index) { hovered = index; schedulePaint(); }
  });
  hand.addEventListener('pointerleave', () => { hovered = -1; schedulePaint(); });
  hand.addEventListener('wheel', event => {
    if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || !stride) return;
    if (event.deltaMode === 0 && Math.abs(event.deltaY) < 24) return;
    const target = Math.round(position()) + Math.sign(event.deltaY);
    if (target < 0 || target >= slots.length) return;
    event.preventDefault();
    centerOn(target);
  }, {passive: false});

  previous.addEventListener('click', () => centerOn(Math.max(0, Math.round(position()) - 1)));
  next.addEventListener('click', () => centerOn(Math.min(slots.length - 1, Math.round(position()) + 1)));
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

  return function renderHand(cards, owner, cardHTML) {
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
    navigation.hidden = slots.length < 2;
    const found = anchor ? slots.findIndex(slot => slot.firstElementChild.dataset.card === anchor) : -1;
    const fallback = anchor ? Math.min(index, slots.length - 1) : Math.floor(slots.length / 2);
    measure(found < 0 ? Math.max(0, fallback) : found);
    if (focused && slots.length) {
      const button = slots.find(slot => slot.firstElementChild.dataset.card === focused)?.firstElementChild;
      (button || slots[Math.min(index, slots.length - 1)].firstElementChild).focus({preventScroll: true});
    }
    // Set the fan geometry before the draw effect measures its landing card.
    if (frame) cancelAnimationFrame(frame);
    paint();
  };
}

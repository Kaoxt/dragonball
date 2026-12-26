export function setupArenaHand(hand) {
  let slots = [], stride = 0, width = 0, cardWidth = 0, centerIndex = 0, frame = 0, previewIndex = -1, lastMarkup;
  let handLeft = 0, originDirty = true, scrollTimer = 0, paintedScroll = -1;
  const reader = document.getElementById('hand-preview');
  const mat = hand.closest('.shared-playmat');
  const art = reader.querySelector('img'), caption = reader.querySelector('strong');
  let shownCard = null, scrollIntent = false, browsingTimer = 0;
  function fitReaderToViewport() {
    if (reader.hidden) return;
    const bounds = mat.getBoundingClientRect();
    reader.style.setProperty('--preview-clip-top', Math.max(0, -bounds.top) + 'px');
    reader.style.setProperty('--preview-clip-bottom', Math.max(0, bounds.bottom - window.innerHeight) + 'px');
  }
  function showCard(button) {
    if (shownCard === button) return;
    const opening = reader.hidden && button;
    shownCard = button;
    reader.hidden = !button;
    if (opening) fitReaderToViewport();
    const src = button?.querySelector('img')?.getAttribute('src');
    reader.toggleAttribute('data-landscape', button?.dataset.orientation === 'landscape');
    art.hidden = !src;
    if (src) art.src = src;
    else art.removeAttribute('src');
    caption.hidden = Boolean(src);
    caption.textContent = button?.getAttribute('title') || '';
  }
  function browseScroll() {
    scrollIntent = true;
    clearTimeout(browsingTimer);
    browsingTimer = setTimeout(() => { scrollIntent = false; preview(-1); }, 850);
  }
  const painted = new WeakMap();
  const alternate = () => document.documentElement.dataset.siteVariant === 'v3';

  function position() {
    return stride ? Math.max(0, Math.min(slots.length - 1, hand.scrollLeft / stride)) : 0;
  }

  function paint() {
    frame = 0;
    const center = position();
    paintedScroll = hand.scrollLeft;
    centerIndex = center;
    const peak = previewIndex;
    const compactFan = alternate();
    showCard(compactFan ? null : slots[peak]?.firstElementChild || null);
    hand.toggleAttribute('data-hand-preview', peak >= 0);
    const maxTilt = compactFan ? 5 : 11;
    const degreesPerCard = maxTilt / Math.max(1, Math.min(3, (slots.length - 1) / 2));
    const furthestCenter = Math.max(center, slots.length - 1 - center) * stride;
    hand.toggleAttribute('data-hand-fits', slots.length > 0 && furthestCenter + cardWidth / 2 <= width / 2 + 1);
    // The scroll container clips distant cards. Only promote and paint the
    // visible neighborhood, and never restart a transform that hasn't changed.
    const reach = stride ? Math.ceil((width + cardWidth) / (2 * stride)) + 1 : 1;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i], near = Math.abs(i - center) <= reach;
      if (slot.hasAttribute('data-hand-near') !== near) slot.toggleAttribute('data-hand-near', near);
      if (!near) continue;
      const lift = i === peak ? 1 : 0;
      const turn = lift ? 0 : Math.max(-maxTilt, Math.min(maxTilt, (i - center) * degreesPerCard));
      const restingOffset = compactFan ? .01 + Math.abs(turn) * .008 : .025 + Math.abs(turn) * .005;
      const y = lift && compactFan ? 'calc(0px - var(--hand-rise,1px))' : (cardWidth * (lift ? -.08 : restingOffset)).toFixed(2) + 'px';
      const scale = 1 + (compactFan ? .045 : .16) * lift;
      let x = '0';
      if (lift && compactFan) {
        // Pull a partially visible preview inside the scrollport without moving the slots under the finger.
        const slotCenter = width / 2 + (i - center) * stride;
        const inset = cardWidth * scale / 2 + 3;
        const visibleCenter = Math.max(inset, Math.min(width - inset, slotCenter));
        x = (visibleCenter - slotCenter).toFixed(2) + 'px';
      }
      const transform = `translate3d(${x},${y},0) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      const zIndex = String(100 + i + Math.round(lift * slots.length));
      const previous = painted.get(slot);
      if (previous?.transform !== transform) slot.firstElementChild.style.transform = transform;
      if (previous?.zIndex !== zIndex) slot.style.zIndex = zIndex;
      painted.set(slot, {transform, zIndex});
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
    // A touch stays targeted at its starting card. Use the left edges of the
    // unscaled slots so raising a card cannot change which strip is hit next.
    if (originDirty) {
      handLeft = hand.getBoundingClientRect().left + hand.clientLeft;
      originDirty = false;
    }
    const offset = clientX - handLeft - width / 2;
    const index = stride ? Math.floor(position() + (offset + cardWidth / 2) / stride) : 0;
    const target = Math.min(slots.length - 1, Math.max(0, index));
    preview(target);
    return slots[target]?.firstElementChild;
  }

  function centerOn(index, centerFan = false) {
    // Keep a complete, visible fan centered while browsing its cards.
    const fits = slots.length > 0 && cardWidth + (slots.length - 1) * stride <= width;
    centerIndex = fits && (centerFan || alternate()) ? (slots.length - 1) / 2 : index;
    previewIndex = -1;
    hand.scrollLeft = Math.max(0, centerIndex) * stride;
    schedulePaint();
  }

  function measure(index, centerFan = false) {
    width = hand.clientWidth;
    originDirty = true;
    cardWidth = slots[0]?.offsetWidth || 0;
    // Measure the untransformed slots only when layout changes. Preserve the
    // fractional overlap stride to avoid cumulative drift across a large hand.
    const first = slots[0]?.getBoundingClientRect();
    stride = slots.length > 1 ? slots[1].getBoundingClientRect().left - first.left : 0;
    centerOn(index, centerFan);
  }

  new ResizeObserver(() => {
    if (hand.clientWidth && width !== hand.clientWidth) measure(centerIndex, !hand.contains(document.activeElement));
  }).observe(hand);

  function scrolling() {
    hand.classList.add('is-scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => hand.classList.remove('is-scrolling'), 140);
  }
  hand.addEventListener('scroll', () => {
    // Firefox can deliver a queued scroll after the mouse has already previewed
    // a card at that offset. Keep that newer preview; clear it for fresh motion.
    if (hand.scrollLeft !== paintedScroll && scrollIntent) {
      previewIndex = Math.round(position());
      browseScroll();
    }
    scrolling(); schedulePaint();
  }, {passive: true});
  // Refresh the hit-test origin on entry or document movement, not after each
  // transform write. Touch previews still update immediately at card boundaries.
  hand.addEventListener('pointerenter', () => { originDirty = true; }, {passive: true});
  hand.addEventListener('pointerdown', () => { originDirty = true; }, {passive: true});
  window.addEventListener('scroll', event => {
    originDirty = true;
    if (event.target !== hand) fitReaderToViewport();
  }, {passive: true, capture: true});
  window.addEventListener('resize', fitReaderToViewport, {passive: true});
  hand.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || event.buttons) return;
    if (event.target.closest('.hand-slot')) previewAt(event.clientX);
    else preview(-1);
  });
  hand.addEventListener('pointermove', event => {
    if (event.buttons && !hand.hasAttribute('data-hand-fits')) browseScroll();
  }, {passive:true});
  hand.addEventListener('touchmove', () => {
    if (!hand.hasAttribute('data-hand-fits')) browseScroll();
  }, {passive:true});
  hand.addEventListener('wheel', event => {
    if (!event.ctrlKey && (event.deltaX || event.shiftKey)) browseScroll();
  }, {passive:true});
  hand.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') preview(-1);
  });
  hand.addEventListener('wheel', event => {
    if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || !stride) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1);
    const current = hand.scrollLeft, end = hand.scrollWidth - width;
    const target = Math.max(0, Math.min(end, current + delta));
    if (Math.abs(target - current) < .5) return;
    event.preventDefault();
    browseScroll(); scrolling();
    previewIndex = Math.round(target / stride);
    hand.scrollLeft = target;
    schedulePaint();
  }, {passive: false});

  hand.addEventListener('keydown', event => {
    const index = slots.indexOf(event.target.closest('.hand-slot'));
    if (index < 0) return;
    const to = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: slots.length - 1}[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const target = Math.max(0, Math.min(slots.length - 1, to));
    slots[target].firstElementChild.focus({preventScroll: true});
    centerOn(target); preview(target);
  });
  hand.addEventListener('focusin', event => {
    if (!event.target.matches('button:focus-visible')) return;
    const index = slots.indexOf(event.target.closest('.hand-slot'));
    if (index >= 0) { centerOn(index); preview(index); }
  });

  hand.addEventListener('focusout', event => {
    if (!hand.contains(event.relatedTarget)) preview(-1);
  });

  function render(cards, owner, cardHTML) {
    const markup = cards.map(card => '<div class="hand-slot">' + cardHTML(card, owner, 'hand') + '</div>').join('')
      || '<p class="empty" aria-label="Your hand is empty"></p>';
    const sameSeat = hand.dataset.owner === String(owner);
    if (sameSeat && markup === lastMarkup) return;
    const index = Math.round(position());
    const anchor = sameSeat && slots[index]?.firstElementChild.dataset.card;
    const focused = sameSeat && hand.contains(document.activeElement) && document.activeElement.dataset.card;
    hand.dataset.owner = owner;
    scrollIntent = false;
    clearTimeout(browsingTimer);
    lastMarkup = markup;
    hand.innerHTML = markup;
    slots = Array.from(hand.querySelectorAll('.hand-slot'));
    const found = anchor ? slots.findIndex(slot => slot.firstElementChild.dataset.card === anchor) : -1;
    const fallback = anchor ? Math.min(index, slots.length - 1) : (slots.length - 1) / 2;
    measure(found < 0 ? Math.max(0, fallback) : found, !focused);
    if (focused && slots.length) {
      const button = slots.find(slot => slot.firstElementChild.dataset.card === focused)?.firstElementChild;
      (button || slots[Math.min(index, slots.length - 1)].firstElementChild).focus({preventScroll: true});
    }
    // Set the fan geometry before the draw effect measures its landing card.
    paintNow();
  }

  function clearPreview() {
    scrollIntent = false;
    clearTimeout(browsingTimer);
    preview(-1);
  }
  window.addEventListener('blur', clearPreview);
  return {render, previewAt, clearPreview};
}

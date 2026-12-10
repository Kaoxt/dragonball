export function setupArenaFullscreen(notify, layoutTable) {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('.arena-fullscreen-toggle');
  for (const button of buttons) {
    button.innerHTML = '<svg class="fullscreen-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path class="fullscreen-enter" d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><path class="fullscreen-exit" d="M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5"/></svg><span class="fullscreen-label">Full Screen</span>';
    button.setAttribute('aria-label', 'Full Screen'); button.setAttribute('aria-pressed','false'); button.title='Full Screen';
  }
  const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  let expanded = false;

  function showExpanded(open) {
    const layoutChanged = expanded !== open;
    expanded = open;
    root.classList.toggle('arena-expanded', open);
    const exitLabel = nativeElement() === root ? 'Exit Full Screen' : 'Exit Expanded View';
    for (const button of buttons) {
      const label = open ? exitLabel : 'Full Screen';
      button.querySelector('.fullscreen-label').textContent = label;
      button.setAttribute('aria-label', label); button.setAttribute('aria-pressed', String(open)); button.title = label;
    }
    if (layoutChanged) layoutTable();
  }

  async function close() {
    showExpanded(false);
    if (nativeElement() !== root) return;
    try {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } catch {
      showExpanded(nativeElement() === root);
    }
  }

  function explainExpandedView() {
    // Expanded mode needs no site toast. Native browser safety notices cannot be suppressed.
    if (expanded && !nativeElement()) showExpanded(true);
  }

  async function toggle() {
    if (expanded) return close();
    showExpanded(true);
    // Keep document-level dialogs, combat prompts and drag animations on screen.
    try {
      if (root.requestFullscreen && document.fullscreenEnabled !== false) {
        await root.requestFullscreen({navigationUI: 'hide'});
      } else if (root.webkitRequestFullscreen && document.webkitFullscreenEnabled !== false) {
        await root.webkitRequestFullscreen();
      } else {
        explainExpandedView();
      }
    } catch {
      explainExpandedView();
    }
  }

  function fullscreenChanged() {
    // A pending browser request can finish after the player exits or leaves the table.
    if (nativeElement() === root && !expanded) return close();
    showExpanded(nativeElement() === root);
  }

  for (const button of buttons) button.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('webkitfullscreenchange', fullscreenChanged);
  document.addEventListener('webkitfullscreenerror', explainExpandedView);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      close();
    }
  });
  return {close};
}

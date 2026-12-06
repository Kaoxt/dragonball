export function setupArenaFullscreen(notify, layoutTable) {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('.arena-fullscreen-toggle');
  const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  let expanded = false;

  function showExpanded(open) {
    const layoutChanged = expanded !== open;
    expanded = open;
    root.classList.toggle('arena-expanded', open);
    const exitLabel = nativeElement() === root ? 'Exit Full Screen' : 'Exit Expanded View';
    for (const button of buttons) button.textContent = open ? exitLabel : 'Full Screen';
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
    if (expanded && !nativeElement()) notify('Arena expanded. Your browser keeps its controls visible.');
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

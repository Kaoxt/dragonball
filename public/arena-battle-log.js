// Keep the existing log and chat mounted while the panel is tucked away.
export function setupBattleLog() {
  const panel = document.getElementById('battle-log');
  const toggle = document.getElementById('battle-log-toggle');
  const content = document.getElementById('battle-log-content');
  const log = document.getElementById('log');
  const compact = window.matchMedia('(max-width: 1000px)');

  function setOpen(open, restoreFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', `${open ? 'Collapse' : 'Expand'} Battle Log`);
    content.hidden = !open;
    if (open) log.scrollTop = log.scrollHeight;
    if (restoreFocus) toggle.focus({preventScroll: true});
  }

  toggle.addEventListener('click', () => setOpen(content.hidden));
  document.addEventListener('click', event => {
    if (compact.matches && !content.hidden && !panel.contains(event.target)) {
      setOpen(false, panel.contains(document.activeElement));
    }
  });
  // Handle Escape before the global navigation handler can move keyboard focus.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !content.hidden && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false, true);
    }
  }, true);

  return {close: () => setOpen(false)};
}

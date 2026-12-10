// Keep the existing log and chat mounted while the panel is tucked away.
export function setupBattleLog(catalog = [], cardImage = card => card.image) {
  const panel = document.getElementById('battle-log');
  const toggle = document.getElementById('battle-log-toggle');
  const content = document.getElementById('battle-log-content');
  const log = document.getElementById('log');
  const logTab = document.getElementById('arena-log-tab'), settingsTab = document.getElementById('arena-settings-tab');
  function selectPane(settings) {
    logTab.setAttribute('aria-pressed',String(!settings)); settingsTab.setAttribute('aria-pressed',String(settings));
    document.getElementById('arena-log-pane').hidden=settings;
    document.getElementById('arena-settings-pane').hidden=!settings;
    if(!settings)log.scrollTop=log.scrollHeight;
  }
  logTab.addEventListener('click',()=>selectPane(false)); settingsTab.addEventListener('click',()=>selectPane(true));
  const compact = window.matchMedia('(max-width: 1000px)');
  const byWord = new Map();
  const names = new Map();
  for (const card of catalog) {
    const name = card.name?.toLowerCase();
    if (!name || name.length < 4) continue;
    if (!names.has(name)) {
      names.set(name, []);
      const word = name.match(/[a-z0-9]+/)?.[0];
      if (!byWord.has(word)) byWord.set(word, []);
      byWord.get(word).push(name);
    }
    names.get(name).push(card);
  }
  let lastRender = '';

  function render(game, seat) {
    const key = JSON.stringify([game.matchId, seat, game.log]);
    if (key === lastRender) return;
    lastRender = key;
    const follow = content.hidden || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const scrollTop = log.scrollTop;
    const publicCards = game.players.flatMap(p => [
      ...p.personalities, p.mastery, p.sensei,
      ...Object.entries(p.zones).filter(([zone, cards]) => !['hand','deck','senseiDeck'].includes(zone) && Array.isArray(cards)).flatMap(([,cards]) => cards)
    ]).filter(card => card && !card.faceDown);
    const rows = game.log.map(entry => {
      const item = document.createElement('li');
      const owner = game.players.map((p, seat) => ({name:p.name, seat})).sort((a,b) => b.name.length-a.name.length).find(p => entry.text.startsWith(p.name + ' '))?.seat ?? -1;
      const detail = owner < 0 ? entry.text : entry.text.slice(game.players[owner].name.length + 1);
      const kind = logKind(detail);
      item.className = `battle-entry battle-entry-${kind} ${owner < 0 ? 'battle-system' : owner === seat ? 'battle-self' : 'battle-opponent'}`;
      if (/^Turn \d+ ·/.test(entry.text)) {
        item.className = 'battle-turn'; item.textContent = entry.text; return item;
      }
      const body = document.createElement('div'); body.className = 'battle-entry-body';
      const header = document.createElement('div'); header.className = 'battle-entry-heading';
      const actor = document.createElement('strong'); actor.textContent = owner < 0 ? 'Arena' : game.players[owner].name;
      const type = document.createElement('span'); type.className = 'battle-entry-kind'; type.textContent = kind;
      const time = document.createElement('time'); time.dateTime = new Date(entry.at).toISOString();
      time.textContent = new Date(entry.at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
      header.append(actor, type, time);
      const message = document.createElement('p'); message.textContent = detail.replace(/^:\s*/, '');
      body.append(header, message);
      const lower = detail.toLowerCase();
      const candidates = new Set((lower.match(/[a-z0-9]+/g) || []).flatMap(word => byWord.get(word) || []));
      const name = ['chat', 'setup'].includes(kind) ? null : [...candidates].filter(name => {
        const index = lower.indexOf(name);
        return index >= 0 && !/[a-z0-9]/.test(lower[index - 1] || '') && !/[a-z0-9]/.test(lower[index + name.length] || '');
      }).sort((a,b) => b.length - a.length)[0];
      const known = name && [...new Map(publicCards.filter(card => card.name?.toLowerCase() === name).map(card => [card.id, card])).values()];
      const variants = name && names.get(name);
      const card = known?.length === 1 ? known[0] : variants?.length === 1 ? variants[0] : null;
      if (card && cardImage(card)) {
        const art = document.createElement('img'); art.className = 'battle-entry-art';
        art.src = cardImage(card); art.alt = ''; art.loading = 'lazy'; art.referrerPolicy = 'no-referrer';
        item.append(art);
      } else {
        const icon = document.createElement('span'); icon.className = 'battle-entry-icon'; icon.setAttribute('aria-hidden','true');
        icon.textContent = ({attack:'↗',defense:'◇',damage:'−',draw:'▤',power:'✦',recovery:'↺',chat:'…',turn:'→',setup:'◇',action:'•'})[kind];
        item.append(icon);
      }
      item.append(body); return item;
    });
    log.replaceChildren(...rows);
    log.scrollTop = follow ? log.scrollHeight : scrollTop;
  }

  function setOpen(open, restoreFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', `${open ? 'Close' : 'Open'} Arena Menu`);
    content.hidden = !open;
    if (open && !document.getElementById('arena-log-pane').hidden) log.scrollTop = log.scrollHeight;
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

  return {close: () => setOpen(false), render};
}

export function logKind(text) {
  if (/^:/.test(text)) return 'chat';
  if (/^setup:|^loaded \d+ Life Deck|^finished setup|takes the first turn|goes first/i.test(text)) return 'setup';
  if (/damage.*applied|(?:life cards?|stages).*applied|took .*damage|life cards? .*damage/i.test(text)) return 'damage';
  if (/blocked|stopped|defen[cs]e|endurance prevented/i.test(text)) return 'defense';
  if (/may respond|used .*attack/i.test(text)) return 'attack';
  if (/\bdrew\b|draw step/i.test(text)) return 'draw';
  if (/rejuvenat|recover/i.test(text)) return 'recovery';
  if (/\b(?:anger|power|stages?|levels?)\b/i.test(text)) return 'power';
  if (/turn|passed|combat step/i.test(text)) return 'turn';
  return 'action';
}

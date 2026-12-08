import {arenaAvatar, DEFAULT_AVATAR} from './arena-identity.js';
export function setupMatchup() {
  const dialog = document.createElement('dialog');
  dialog.id = 'arena-matchup';
  dialog.setAttribute('aria-label', 'Matchup');
  document.body.append(dialog);
  const seen = new Set();
  const waiting = [];
  let timer;
  const close = (discard = false) => { clearTimeout(timer); if (discard) waiting.length = 0; if (dialog.open) dialog.close(); };
  dialog.addEventListener('close', () => { for (const run of waiting.splice(0)) run(); });
  dialog.addEventListener('click', e => { if (e.target.closest('button')) close(); });
  return {
    close,
    after(run) { if (dialog.open) waiting.push(run); else run(); },
    render(game, seat) {
      if (game.status !== 'playing') return close();
      const key = game.matchId;
      if (!key || seen.has(key)) return;
      seen.add(key);
      try { if (sessionStorage.getItem('arena-intro:' + key)) return; sessionStorage.setItem('arena-intro:' + key, '1'); } catch { /* The in-memory guard still prevents replay. */ }
      // Reconnecting to an established game should never interrupt an attack.
      if (game.turnNumber !== 1 || game.phase !== 'Draw') return;
      dialog.replaceChildren();
      for (const owner of [1 - seat, seat]) {
        const player = game.players[owner];
        const banner = document.createElement('div');
        banner.className = 'matchup-banner ' + (owner === seat ? 'matchup-self' : 'matchup-opponent');
        const avatar = document.createElement('img');
        avatar.src = arenaAvatar(player.avatarUrl); avatar.alt = ''; avatar.referrerPolicy = 'no-referrer';
        avatar.onerror = () => { avatar.onerror = null; avatar.src = DEFAULT_AVATAR; };
        const name = document.createElement('strong'); name.textContent = player.name;
        const first = document.createElement('span'); first.textContent = owner === game.turn ? 'Going first' : 'Going second';
        banner.append(avatar, name, first); dialog.append(banner);
      }
      const versus = document.createElement('b'); versus.className = 'matchup-vs'; versus.textContent = 'VS';
      const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'matchup-skip'; skip.textContent = 'Continue';
      dialog.append(versus, skip); dialog.showModal();
      timer = setTimeout(close, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1400 : 3200);
    }
  };
}

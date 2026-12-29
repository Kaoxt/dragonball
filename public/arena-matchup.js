import {characterHTML, styleCharacterPortraits} from './arena-character.js?v=20261228-avatars';
import {portraitCharacter, portraitUrl} from './arena-portraits.js?v=20261228-avatars';
export function setupMatchup(imageFor) {
  const dialog = document.createElement('dialog');
  dialog.id = 'arena-matchup';
  dialog.setAttribute('aria-label', 'Matchup');
  const mat = document.querySelector('.shared-playmat');
  mat.append(dialog);
  function fitPlaymat() {
    const box = mat.getBoundingClientRect();
    Object.assign(dialog.style, {left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px'});
  }
  const observer = new ResizeObserver(() => { if (dialog.open) fitPlaymat(); });
  function show() {
    fitPlaymat();
    dialog.showModal();
    observer.observe(mat);
    window.addEventListener('scroll', fitPlaymat, true);
    window.addEventListener('resize', fitPlaymat);
    fitPlaymat();
  }
  dialog.addEventListener('close', () => {
    observer.disconnect();
    window.removeEventListener('scroll', fitPlaymat, true);
    window.removeEventListener('resize', fitPlaymat);
  });
  const seen = new Set();
  const preloaded = new Set();
  const waiting = [];
  const timers = new Set();
  const later = (run, delay) => { const id = setTimeout(() => { timers.delete(id); run(); }, delay); timers.add(id); };
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  let revealCoin;
  const close = (discard = false) => { clearTimers(); revealCoin = null; if (discard) waiting.length = 0; if (dialog.open) dialog.close(); };
  dialog.addEventListener('close', () => { for (const run of waiting.splice(0)) run(); });
  dialog.addEventListener('cancel', e => { if (revealCoin) { e.preventDefault(); revealCoin(); } else clearTimers(); });
  return {
    close,
    after(run) { if (dialog.open) waiting.push(run); else run(); },
    render(game, seat) {
      // Use the setup window to load just the two portraits for the short intro.
      if (game.status === 'setup') for (const player of game.players) {
        const url = portraitUrl(portraitCharacter(player.personalities[0]), player.avatarId, {hd:true});
        if (!url || preloaded.has(url)) continue;
        preloaded.add(url);
        const image = new Image();
        image.referrerPolicy = 'no-referrer';
        image.src = url;
      }
      if (game.status !== 'playing') return close();
      const key = game.matchId;
      if (!key || seen.has(key)) return;
      seen.add(key);
      try { if (sessionStorage.getItem('arena-intro:' + key)) return; sessionStorage.setItem('arena-intro:' + key, '1'); } catch { /* The in-memory guard still prevents replay. */ }
      // Reconnecting to an established game should never interrupt an attack.
      if (game.turnNumber !== 1 || game.phase !== 'Draw') return;
      clearTimers();
      dialog.replaceChildren(); dialog.className = '';
      const coin = game.firstPlayer?.method === 'coin';
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const labels = [];
      for (const owner of [1 - seat, seat]) {
        const player = game.players[owner];
        const banner = document.createElement('div');
        banner.className = 'matchup-banner ' + (owner === seat ? 'matchup-self' : 'matchup-opponent');
        const portrait = document.createElement('div'); portrait.className = 'matchup-portrait';
        portrait.innerHTML = characterHTML(player, imageFor, {hd:true});
        styleCharacterPortraits(portrait);
        const name = document.createElement('strong'); name.textContent = player.name;
        name.style.setProperty('--matchup-name-length', String(Math.max(1, Array.from(player.name).length)));
        const first = document.createElement('span');
        first.textContent = coin ? (owner === 0 ? 'Heads' : 'Tails') : (owner === game.turn ? 'Going first' : 'Going second');
        labels[owner] = first;
        banner.append(portrait, name, first); dialog.append(banner);
      }
      const versus = document.createElement('div'); versus.className = 'matchup-vs';
      const mark = document.createElement('img'); mark.src = '/arena/matchup-vs.svg'; mark.alt = 'VS';
      versus.append(mark); dialog.append(versus);
      if (coin) {
        const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'matchup-skip'; skip.textContent = 'Skip animation';
        skip.addEventListener('click', () => revealCoin?.()); dialog.append(skip);
        const face = game.firstPlayer.face;
        const panel = document.createElement('section'); panel.className = 'matchup-coin'; panel.hidden = true;
        panel.setAttribute('aria-label', 'First-player coin flip'); panel.dataset.face = face;
        const title = document.createElement('h2'); title.textContent = 'Who goes first?';
        const launch = document.createElement('div'); launch.className = 'coin-launch'; launch.setAttribute('aria-hidden', 'true');
        const rotor = document.createElement('div'); rotor.className = 'coin-rotor';
        rotor.style.setProperty('--coin-end', face === 'heads' ? '1800deg' : '1980deg');
        for (const depth of [-1.5, -.5, .5, 1.5]) {
          const edge = document.createElement('i'); edge.className = 'coin-edge'; edge.style.setProperty('--coin-depth', depth + 'px'); rotor.append(edge);
        }
        for (const side of ['front', 'back']) { const surface = document.createElement('div'); surface.className = 'coin-face coin-' + side; rotor.append(surface); }
        launch.append(rotor);
        const result = document.createElement('p'); result.className = 'coin-result'; result.setAttribute('role', 'status'); result.textContent = 'Flipping…';
        panel.append(title, launch, result); dialog.append(panel);
        const showCoin = () => { dialog.classList.add('matchup-coin-phase'); panel.hidden = false; };
        revealCoin = () => {
          clearTimers(); revealCoin = null; showCoin();
          launch.classList.remove('is-flipping'); rotor.classList.remove('is-flipping'); rotor.classList.add('coin-landed');
          panel.dataset.revealed = 'true';
          result.textContent = `${face === 'heads' ? 'Heads' : 'Tails'} · ${game.players[game.firstPlayer.winner].name} goes first`;
          for (const owner of [0, 1]) labels[owner].textContent = owner === game.firstPlayer.winner ? 'Going first' : 'Going second';
          skip.remove(); later(close, 2200);
        };
        show();
        if (reduced) revealCoin();
        else later(() => { showCoin(); launch.classList.add('is-flipping'); rotor.classList.add('is-flipping'); later(() => revealCoin?.(), 2200); }, 900);
      } else {
        show(); later(close, reduced ? 1400 : 3200);
      }
    }
  };
}

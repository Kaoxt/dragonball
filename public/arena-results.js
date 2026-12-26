import {characterHTML, styleCharacterPortraits} from './arena-character.js?v=20261209-matchup-form';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function setupMatchResults(imageFor) {
  const dialog = document.createElement('dialog');
  dialog.id = 'arena-results'; dialog.setAttribute('aria-labelledby','match-result-title');
  document.body.append(dialog);
  let current, currentSeat, shown = '', page = 'celebration', returnFocus;
  function close() { if(dialog.open) dialog.close(); }
  function paint() {
    const game = current, seat = currentSeat;
    if(!game || game.status !== 'finished' || !game.players[game.winner]) return close();
    const winner = game.players[game.winner], won = game.winner === seat;
    const card = winner.personalities[winner.level-1], art = card && imageFor(card);
    const outcome = won ? 'WIN' : 'LOSE';
    const ending = [...game.log].reverse().find(e => /wins by|conceded the game/i.test(e.text));
    dialog.className = `match-results ${won ? 'is-victory' : 'is-defeat'} results-${page}`;
    if (page === 'log') {
      dialog.innerHTML = '<div class="results-log-heading"><h2 id="match-result-title">Battle Log</h2><button type="button" data-results="summary">Back to Results</button></div><ol class="results-log" aria-label="Match battle log"></ol>';
      const list = dialog.querySelector('ol');
      // Reuse the public, already-rendered event rows. Hidden hands stay private.
      for(const row of document.querySelectorAll('#log > li')) list.append(row.cloneNode(true));
      list.scrollTop = list.scrollHeight;
      return;
    }
    dialog.innerHTML = `<div class="results-sparks" aria-hidden="true"></div><div class="results-heading">
        <h2 id="match-result-title"><span>${outcome}</span><img src="/arena/result-${outcome.toLowerCase()}.svg" alt="" draggable="false"></h2>
        ${characterHTML(game.players[seat],imageFor)}<p>${esc(game.players[seat].name)}</p>
        <b>VS</b><span class="results-rival">${esc(game.players[1-seat].name)}</span>${characterHTML(game.players[1-seat],imageFor)}
      </div>
      <div class="results-card">${art ? `<img src="${esc(art)}" alt="${esc(card.name)}" draggable="false">` : ''}${page === 'summary' ? `<p>Winning Personality · ${esc(card?.name || winner.name)}</p>` : ''}</div>
      ${page === 'summary' ? `<div class="results-details"><p>${esc(ending?.text || winner.name + ' wins the game.')}</p><dl><div><dt>Turns played</dt><dd>${esc(game.turnNumber)}</dd></div><div><dt>Your turn order</dt><dd>${game.firstPlayer?.winner === seat ? 'First' : game.firstPlayer?.winner === 1-seat ? 'Second' : '—'}</dd></div></dl></div><div class="results-actions"><button type="button" data-results="log">Battle Log</button><button type="button" data-results="close">Return to Table</button></div>` : '<button class="results-proceed" type="button" data-results="summary">Tap to Continue</button>'}`;
    styleCharacterPortraits(dialog);
  }
  dialog.addEventListener('click', event => {
    const action = event.target.closest('[data-results]')?.dataset.results;
    if(!action) return;
    if(action === 'close') { close(); return; }
    page = action; paint(); dialog.querySelector('button')?.focus({preventScroll:true});
  });
  dialog.addEventListener('cancel', event => {
    if(page === 'log' || page === 'celebration') { event.preventDefault(); page = 'summary'; paint(); }
  });
  dialog.addEventListener('close', () => {
    if(returnFocus?.isConnected && returnFocus.matches(':enabled, a[href], [tabindex]')) returnFocus.focus({preventScroll:true});
    else document.querySelector('[data-show-results]')?.focus({preventScroll:true});
  });
  function open(game,seat,celebrate = false) {
    current = game; currentSeat = seat; page = celebrate ? 'celebration' : 'summary';
    returnFocus = document.activeElement; paint();
    if(!dialog.open && game?.status === 'finished') dialog.showModal();
  }
  return {open, close, render(game,seat) {
    if(game.status !== 'finished') { shown = ''; current = null; close(); return; }
    const key = `${game.matchId}:${seat}:${game.winner}`;
    if(shown === key) return;
    shown = key;
    let celebrate = true;
    try { const stored = 'arena-result:' + key; celebrate = !sessionStorage.getItem(stored); sessionStorage.setItem(stored,'1'); } catch { /* Session guard is optional. */ }
    open(game,seat,celebrate);
  }};
}

import {formats} from './arena-formats.js?v=20261228-regional-deck';
import {validRoom} from './arena-session.js?v=20261228-regional-deck';

const $ = id => document.getElementById(id);

export function setupPublicTables(join) {
  const visibility = $('table-visibility'), lobby = $('lobby');
  const list = $('open-tables'), status = $('tables-status'), refresh = $('tables-refresh');
  const syncVisibility = () => {
    const publicTable = visibility.value === 'public';
    $('create-label').textContent = publicTable ? 'Create Public Table' : 'Create Private Table';
    $('visibility-hint').textContent = publicTable
      ? 'Anyone can see your display name and join while you wait.'
      : 'Only players with your invite link or code can join.';
  };
  visibility.addEventListener('change', syncVisibility);
  syncVisibility();

  let pending = false, last = '';
  function render(tables) {
    const key = JSON.stringify(tables);
    if (key === last) return; // Preserve keyboard focus across background refreshes.
    last = key;
    const focused = list.contains(document.activeElement) && document.activeElement.dataset.room;
    list.replaceChildren(...tables.map(table => {
      const row = document.createElement('li'), detail = document.createElement('div');
      const name = document.createElement('strong'), format = document.createElement('span');
      const button = document.createElement('button');
      name.textContent = table.host;
      format.textContent = formats[table.format].name;
      detail.append(name, format);
      button.type = 'button';
      button.dataset.room = table.id;
      button.className = 'primary';
      button.textContent = 'Join';
      button.setAttribute('aria-label','Join ' + table.host + ' · ' + format.textContent);
      button.onclick = () => join(false,table,button);
      row.append(detail,button);
      return row;
    }));
    if (focused) (list.querySelector('[data-room="'+focused+'"]') || refresh).focus({preventScroll:true});
  }
  async function update() {
    if (lobby.hidden || document.hidden || pending) return;
    refresh.disabled = pending = true;
    try {
      const res = await fetch('/api/rooms',{cache:'no-store'});
      if (!res.ok) throw Error();
      const {tables} = await res.json();
      const open = tables.filter(t => validRoom(t?.id) && Object.hasOwn(formats,t.format) && typeof t.host === 'string');
      render(open);
      status.textContent = open.length ? 'Join with your selected deck using the host’s rules.' : 'No open tables. Create one to invite a challenger.';
    } catch {
      render([]);
      status.textContent = 'Couldn’t load public tables. Try refreshing the list.';
    } finally {
      refresh.disabled = pending = false;
    }
  }
  refresh.onclick = update;
  const watch = new MutationObserver(update);
  watch.observe(lobby,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange', update);
  setInterval(update, 20000);
  update();
  return update;
}

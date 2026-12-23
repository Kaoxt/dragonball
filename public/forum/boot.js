// Load dependent community scripts in order; a failed dependency must not run its consumers.
(async () => {
  const earlyNews = document.currentScript?.hasAttribute('data-news-entry');
  const newsPage = earlyNews || document.getElementById('forum-content')?.dataset.news === 'true';
  const admin = location.pathname.startsWith('/forums/admin');
  const files = admin ? ['media', 'common', 'admin'] : ['common', 'media', 'format', 'forum'];
  // Each page versions the topic renderer through its boot script URL.
  const bootURL = document.currentScript?.src;
  const pageKey = bootURL && new URL(bootURL).searchParams.get('v');
  const forumKey = encodeURIComponent(pageKey || '20261211-forum-action-row');
  const scriptURL = name => name === 'format' ? '/forum/format.js' : '/forum/' + name + '.js?v=' + (['forum','common','admin'].includes(name) ? forumKey : '20261104-navigation-layout');
  // Fetch in parallel, but execute only once each preceding dependency is ready.
  for (const name of files) {
    const preload = document.createElement('link');
    preload.rel = name === 'format' ? 'modulepreload' : 'preload'; preload.as = 'script';
    preload.href = scriptURL(name);
    document.head.append(preload);
  }
  // The News entry runs as soon as its script arrives. Start the actual route
  // read while the rest of the document and its stylesheets are loading.
  let next = 0, busy = false;
  if (earlyNews) {
    const commonReady = script('common').then(() => {
      const {view, key:id, params} = window.DragonForum.readRoute(location);
      const request = { ...Object.fromEntries(params), view: view === 'topic' ? 'newsTopic' : view === 'archive' ? 'newsLegacy' : 'news', ...(id ? {id} : {}) };
      const data = window.DragonForum.api(request, undefined, {reuse:true});
      if (!view && document.documentElement.dataset.siteVariant === 'v3') {
        // Paint the feed as soon as its own data and renderer arrive.
        Promise.all([data, import('/forum/alternate-news.js?v='+forumKey), import('/forum/format.js')])
          .then(([feed, news, format])=>{
            const track=document.querySelector('#news-home .latest-track');
            if (track && location.pathname==='/' && !location.hash && !track.querySelector('a.latest-story')) {
              news.fillLatestStories(track,feed.articles,{rich:format.render,date:window.DragonForum.date});
            }
          }).catch(()=>{}); // The full page loader owns retry and error reporting.
      } else data.catch(()=>{});
      return 1;
    }, () => 0);
    if (document.readyState === 'loading') await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
    next = await commonReady;
  }
  const root = document.getElementById('forum-content');
  const newsHome = newsPage && document.getElementById('news-home');
  function script(name) {
    if (name === 'format') return import(scriptURL(name)).then(format => { window.DragonForumFormat = format; });
    return new Promise((resolve, reject) => {
      const node = document.createElement('script');
      node.src = scriptURL(name);
      node.onload = () => resolve();
      node.onerror = () => { node.remove(); reject(new Error('Unable to load this page. Check your connection and try again.')); };
      document.head.append(node);
    });
  }
  async function start() {
    if (busy) return;
    busy = true;
    const error = document.getElementById('forum-error');
    error.textContent = '';
    const homeFeed = newsHome && location.pathname === '/' && !location.hash;
    if (!homeFeed && !root.querySelector?.('[data-topic-intro]')) {
      root.setAttribute('aria-busy', 'true');
      if (newsHome) {
        newsHome.hidden = true;
        let status = root.querySelector('.news-route-loading');
        if (!status) {
          status = document.createElement('p');
          status.className = 'news-route-loading';
          status.setAttribute('role', 'status');
          root.append(status);
        }
        status.textContent = 'Loading news…';
      } else root.textContent = 'Loading…';
    }
    try {
      if (root.dataset.news === 'true' && !document.documentElement.dataset.siteVariant) await import('/navigation-design.js?v=20261210-current-only');
      while (next < files.length) {
        for (let attempt = 0; ; attempt++) {
          try { await script(files[next]); break; }
          catch (failure) { if (attempt === 2) throw failure; await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt)); }
        }
        // Share the first feed read with the controller while its other scripts initialize.
        if (files[next] === 'common' && homeFeed) {
          window.DragonForum.api({view:'news'}, undefined, {reuse:true}).catch(() => {});
        }
        if (files[next] === 'common' && !newsPage && !admin) {
          const {view, key:id, params} = window.DragonForum.readRoute(location);
          if (view === 'topic') window.DragonForum.api({...Object.fromEntries(params), view, id}, undefined, {reuse:true}).catch(() => {});
        }
        next++;
      }
    } catch (failure) {
      root.removeAttribute('aria-busy');
      error.textContent = failure.message;
      const retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = 'Try again'; retry.onclick = start;
      if (newsHome && !newsHome.hidden) newsHome.querySelector('.latest-track').replaceChildren(retry);
      else if (newsHome) (root.querySelector('.news-route-loading') || root).append(retry);
      else root.replaceChildren(retry);
    } finally { busy = false; }
  }
  start();
})();


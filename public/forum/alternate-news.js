import { NEWS_CATEGORIES, storyImageSource } from './format.js';
const art = '/assets/news/alternate/';
const feedArticles = new WeakMap();

export function articleInFeed(root, id) {
  const link = [...root.querySelectorAll('a.latest-story')].find(item => item.pathname === '/news/' + id);
  return link && {article:feedArticles.get(link), thumbnail:link.closest('.latest-feature')?.querySelector('img')};
}

function storyImage(article, upload, {sizes, lead = false, eager = lead, fallback = false, thumbnail}) {
  const source = storyImageSource(article.id, upload?.getAttribute('src'), fallback);
  if (!source) return null;
  // Keep the feed image in its card when the reader returns from the discussion.
  const image = thumbnail?.getAttribute('src') === source ? thumbnail.cloneNode(false) : new Image();
  image.alt = fallback ? '' : upload?.alt || '';
  image.decoding = 'async';
  image.loading = eager ? 'eager' : 'lazy';
  if (lead) image.fetchPriority = 'high';
  const sourcePath = new URL(source, document.baseURI).pathname;
  const deckMockup = sourcePath === '/assets/news/build-your-next-deck-v3.webp' ||
    sourcePath === '/api/forum/images/58cafd4e-c156-48fc-a53d-96b3ce890d89';
  const name = deckMockup ? 'build-your-next-deck' : sourcePath === art + 'goku-raditz.webp' ? 'goku-raditz' :
    sourcePath === art + 'closed-rulebook.webp' ? 'closed-rulebook' : null;
  if (name) {
    const widths = [320, 480, 640, 960, 1280];
    const candidates = widths.map(width => `${art}${name}-${width}.webp ${width}w`);
    const largest = deckMockup ? art + 'build-your-next-deck-1672.webp' : source;
    candidates.push(`${largest} ${deckMockup ? 1672 : name === 'closed-rulebook' ? 1600 : 1440}w`);
    image.sizes = sizes;
    image.srcset = candidates.join(', ');
  }
  image.src = source;
  if (!deckMockup) return image;
  const picture = document.createElement('picture');
  picture.className = 'news-mockup mockup-feature';
  picture.append(image);
  return picture;
}

const categoryLabel = article => NEWS_CATEGORIES[article.news_category] || NEWS_CATEGORIES['site-updates'];

function storyCard(article, {rich, date}, layout, lead = false, eager = lead) {
  const parsed = document.createElement('template');
  parsed.innerHTML = rich(article.body);
  const upload = parsed.content.querySelector('.forum-post-image img');
  const sizes = layout === 'row' ? 'auto, min(232px, 30vw)' : layout === 'spotlight'
    ? 'min(700px, 80vw)'
    : '(min-width: 1001px) min(405px, 27vw), (min-width: 900px) and (orientation: landscape) 27vw, min(640px, 85vw)';
  const link = document.createElement('a');
  link.className = 'latest-story';
  link.href = '/news/' + article.id;
  const heading = document.createElement('h3');
  heading.textContent = article.title;
  feedArticles.set(link, article);
  const image = storyImage(article, upload, {sizes, lead, eager, fallback:true});
  const card = document.createElement('article');
  card.className = 'latest-feature';
  let copy = card;
  if (layout === 'row') {
    card.classList.add('archive-row');
    copy = document.createElement('div');
    card.append(image, copy);
  } else link.append(image);
  link.append(heading);
  const meta = document.createElement('div');
  meta.className = 'latest-story-meta';
  const published = article.created_at ? new Date(article.created_at) : null;
  if (published && Number.isFinite(published.getTime())) {
    const time = document.createElement('time');
    time.dateTime = published.toISOString();
    time.textContent = date(article.created_at);
    meta.append(time);
    const age = Date.now() - published.getTime();
    if (age >= 0 && age < 7 * 86400000) {
      const badge = document.createElement('span');
      badge.className = 'latest-new';
      badge.textContent = 'New';
      heading.append(' ', badge);
    }
  }
  const category = document.createElement('span');
  category.className = 'latest-category';
  category.textContent = categoryLabel(article);
  const comments = document.createElement('a');
  const count = article.reply_count ?? 0;
  comments.className = 'latest-comment-link';
  comments.href = link.pathname + '?comments=1';
  const label = count === 1 ? 'Comment' : 'Comments';
  if (layout === 'home') {
    comments.innerHTML = window.DragonForum.stat('posts', count, label);
  } else {
    const suffix = document.createElement('span');
    suffix.textContent = ' ' + label;
    comments.append(String(count), suffix);
  }
  comments.setAttribute('aria-label', `${count} ${label} on ${article.title}`);
  meta.append(category, comments);
  copy.append(link, meta);
  return card;
}

export function renderNewsArticle(root, article, {rich, date, esc, back, releaseLink}, thumbnail) {
  document.title = article.title + ' | News | Dragon Ball OCG';
  const release = releaseLink(article);
  const template = document.createElement('template');
  const returnLink = history.state?.fromNewsCategory ? back('/#all-news', 'All News') : back('/', 'Latest News');
  template.innerHTML = `<nav class="story-navigation" aria-label="News navigation">${returnLink}</nav>
    <article class="story-detail" aria-labelledby="story-title">
      <h1 id="story-title" class="story-headline" tabindex="-1">${esc(article.title)}</h1>
      <div class="story-byline"><time datetime="${esc(article.created_at)}">${date(article.created_at)}</time>
        <span class="latest-category">${esc(categoryLabel(article))}</span></div>
      <div class="story-body forum-rich">${rich(article.body)}</div>
      ${release ? `<div class="story-actions">${release}</div>` : ''}
    </article>`;
  const body = template.content.querySelector('.story-body');
  const first = body.firstElementChild;
  const leadLink = first?.firstElementChild;
  const hasLead = first?.matches('div') && leadLink?.matches('a.forum-post-image') &&
    first.childElementCount === 1 && !first.textContent.trim();
  const hero = storyImage(article, hasLead ? leadLink.querySelector('img') : null,
    {sizes:'(max-width: 800px) 92vw, 800px', lead:true, thumbnail});
  if (hero) {
    const cover = document.createElement('div');
    cover.className = 'story-cover';
    if (hasLead) {
      first.remove();
      if (body.firstElementChild?.matches('br')) body.firstElementChild.remove();
    }
    if (hasLead && article.id !== 4) cover.classList.add('forum-post-image');
    cover.append(hero);
    body.before(cover);
  }
  // The shared forum renderer links uploads to their files. Article images
  // keep the same layout without giving taps a navigation target.
  for (const link of body.querySelectorAll('a.forum-post-image')) {
    const image = document.createElement('span');
    image.className = 'forum-post-image';
    image.append(...link.childNodes);
    link.replaceWith(image);
  }
  root.replaceChildren(template.content);
  const title = root.querySelector('#story-title');
  title.focus({preventScroll:true});
  window.scrollTo(0, 0);
}

function bindCarousel(carousel, signal) {
  const track = carousel.querySelector('.latest-track');
  const previous = carousel.querySelector('.latest-prev');
  const next = carousel.querySelector('.latest-next');
  const cards = [...track.children];
  const dots = carousel.querySelector('.archive-dots');
  if (dots && cards.length > 1) {
    cards.forEach((card, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', 'Show featured story ' + (index + 1));
      dot.onclick = () => track.scrollTo({left:stops[index]});
      dots.append(dot);
    });
  }
  let stops = [];
  let active = 0;

  function update() {
    active = stops.reduce((nearest, stop, i) =>
      Math.abs(stop - track.scrollLeft) < Math.abs(stops[nearest] - track.scrollLeft) ? i : nearest, 0);
    previous.disabled = active === 0;
    next.disabled = active >= stops.length - 1;
    if (dots) [...dots.children].forEach((dot,i) => dot.setAttribute('aria-current', String(i === active)));
  }
  function measure() {
    const end = track.scrollWidth - track.clientWidth;
    const first = cards[0]?.offsetLeft || 0;
    const positions = cards.map(card => Math.min(end, card.offsetLeft - first));
    stops = [...new Set(positions)];
    previous.hidden = next.hidden = stops.length < 2;
    update();
  }
  function step(direction) {
    const stop = stops[active + direction];
    if (stop !== undefined) track.scrollTo({left: stop});
  }
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  track.addEventListener('scroll', update, {passive: true, signal});
  const observer = new ResizeObserver(measure);
  observer.observe(track);
  signal.addEventListener('abort', () => observer.disconnect(), {once:true});
  measure();
}

export function fillLatestStories(track, feed, helpers) {
  const articles = feed.slice(0, 5);
  const previous = [...track.querySelectorAll('a.latest-story')].map(link=>feedArticles.get(link));
  if (articles.length && articles.length === previous.length && articles.every((article,index) =>
    previous[index] && ['id','body','title','created_at','news_category','reply_count'].every(key=>article[key] === previous[index][key]))) return;
  const wide = matchMedia('(min-width: 1001px), (min-width: 900px) and (orientation: landscape)').matches;
  track.replaceChildren(...articles.map((article,index)=>storyCard(article, helpers, 'home', index === 0, index < (wide ? 3 : 2))));
  if (!articles.length) track.textContent = 'No news posts yet.';
}

export function renderAlternateNews(root, data, {home, archive, rich, date, api, signal}) {
  if (!archive) {
    if (home) {
      home.hidden = false;
      if (home.parentNode !== root || home.nextElementSibling) root.replaceChildren(home);
    } else root.replaceChildren(document.getElementById('alternate-news-home').content.cloneNode(true));
    const track = root.querySelector('.latest-track');
    fillLatestStories(track,data.articles,{rich,date});
    track.removeAttribute('aria-busy');
    bindCarousel(root.querySelector('.latest-carousel'), signal);
    return;
  }

  document.title = 'All News | Dragon Ball OCG';
  root.innerHTML = `<section class="news-archive" aria-labelledby="archive-title">
    <div class="latest-archive-heading">
      <a href="/" aria-label="Back to Latest News"><span>Latest News</span></a>
      <h2 id="archive-title" tabindex="-1">All News</h2>
    </div>
    <div class="latest-carousel archive-spotlight" role="group" aria-label="Featured news stories" aria-roledescription="carousel">
      <button class="latest-prev" type="button" aria-label="Previous story" aria-controls="archive-track" hidden></button>
      <div id="archive-track" class="latest-track"></div>
      <button class="latest-next" type="button" aria-label="Next story" aria-controls="archive-track" hidden></button>
      <div class="archive-dots" role="group" aria-label="Choose featured story"></div>
    </div>
    <div class="archive-tabs" role="tablist" aria-label="News categories"></div>
    <div id="news-results" role="tabpanel" tabindex="0">
      <div class="latest-archive-grid"></div>
      <p class="latest-status" role="status"></p>
      <button class="latest-more" type="button" hidden>More</button>
    </div>
  </section>`;
  const featured = root.querySelector('.archive-spotlight');
  if (data.articles.length) {
    const track = featured.querySelector('.latest-track');
    track.append(...data.articles.slice(0,3).map((article,i) =>
      storyCard(article, {rich,date}, 'spotlight', i === 0)));
    bindCarousel(featured, signal);
  } else featured.remove();
  bindArchiveList(root,data,{rich,date,api,signal});
  root.querySelector('#archive-title').focus({preventScroll:true});
  window.scrollTo(0,0);
}

// Category changes update only the list below the three featured stories.
function bindArchiveList(root, data, {rich,date,api,signal}) {
  const tabs = root.querySelector('.archive-tabs');
  const panel = root.querySelector('#news-results');
  const grid = panel.querySelector('.latest-archive-grid');
  const more = panel.querySelector('.latest-more');
  const status = panel.querySelector('.latest-status');
  const seen = new Set();
  let selected, page, request = 0;
  for (const [key, name] of Object.entries({latest:'Latest', ...NEWS_CATEGORIES})) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'news-' + key;
    tab.textContent = name;
    tab.dataset.category = key;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    tab.onclick = () => select(tab);
    tabs.append(tab);
  }
  tabs.onkeydown = event => {
    const items = [...tabs.children];
    const i = items.indexOf(event.target);
    const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:items.length-1}[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    const tab = items[(next+items.length)%items.length];
    tab.focus();
    select(tab);
  };

  function select(tab) {
    if (tab === selected) return;
    selected = tab;
    for (const item of tabs.children) {
      item.tabIndex = item === tab ? 0 : -1;
      item.setAttribute('aria-selected',String(item === tab));
    }
    panel.setAttribute('aria-labelledby',tab.id);
    history.replaceState({...history.state,newsCategory:tab.dataset.category}, '');
    seen.clear();
    grid.replaceChildren();
    page = 0;
    loadPage();
  }

  async function loadPage() {
    const current = ++request;
    const filter = selected.dataset.category;
    const latest = filter === 'latest';
    const previous = seen.size;
    more.disabled = true;
    more.hidden = !page;
    panel.setAttribute('aria-busy','true');
    status.textContent = 'Loading stories…';
    try {
      // Reuse the homepage read when it already contains the whole archive.
      // For longer archives the server filters before applying the page limit.
      let batch;
      if (!page && latest) batch = data;
      else if (!data.hasMore && !page) {
        batch = {articles:data.articles.filter(article => (article.news_category || 'site-updates') === filter)};
      } else {
        batch = await api({view:'news', page:page+1, ...(!latest ? {newsCategory:filter} : {})},undefined,{reuse:true});
      }
      if (signal.aborted || current !== request) return;
      for (const article of batch.articles) {
        if (seen.has(article.id)) continue;
        seen.add(article.id);
        grid.append(storyCard(article,{rich,date},'row'));
      }
      page = batch.page || 1;
      more.textContent = 'More';
      more.hidden = !batch.hasMore;
      status.textContent = !seen.size ? (latest ? 'No news posts yet.' : 'No stories in this category yet.') : '';
      if (previous) {
        const added = seen.size - previous;
        status.textContent = added + (added === 1 ? ' more story loaded.' : ' more stories loaded.');
        grid.children[previous]?.querySelector('a.latest-story').focus({preventScroll:true});
      }
    } catch (error) {
      if (signal.aborted || current !== request) return;
      status.textContent = error.message;
      more.textContent = 'Try again';
      more.hidden = false;
    } finally {
      if (!signal.aborted && current === request) {
        panel.removeAttribute('aria-busy');
        more.disabled = false;
      }
    }
  }
  more.onclick = loadPage;
  select([...tabs.children].find(tab=>tab.dataset.category === history.state?.newsCategory) || tabs.firstElementChild);
}

import { storyImageSource } from './format.js';
const art = '/assets/news/alternate/';
const feedArticles = new WeakMap();

export function articleInFeed(root, id) {
  const link = [...root.querySelectorAll('a.latest-story')].find(item => item.pathname === '/news/' + id);
  return link && {article:feedArticles.get(link), thumbnail:link.querySelector('img')};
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

function storyCard(article, {rich, date}, featured, lead = false, eager = lead) {
  const parsed = document.createElement('template');
  parsed.innerHTML = rich(article.body);
  const upload = parsed.content.querySelector('.forum-post-image img');
  const sizes = featured
    ? '(min-width: 1001px) min(405px, 27vw), (min-width: 900px) and (orientation: landscape) 27vw, min(640px, 85vw)'
    : 'auto, min(700px, 47vw)';
  const link = document.createElement('a');
  link.className = 'latest-story';
  link.href = '/news/' + article.id;
  const heading = document.createElement('h3');
  heading.textContent = article.title;
  feedArticles.set(link, article);
  link.append(storyImage(article, upload, {sizes, lead, eager, fallback:true}));
  link.append(heading);
  if (featured) {
    const card = document.createElement('article');
    card.className = 'latest-feature';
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
    if (article.author) {
      const author = document.createElement('span');
      author.className = 'latest-author';
      author.textContent = article.author;
      meta.append(author);
    }
    const comments = document.createElement('a');
    const count = article.reply_count ?? 0;
    comments.className = 'latest-comment-link';
    comments.href = link.pathname + '?comments=1';
    comments.textContent = count + (count === 1 ? ' Comment' : ' Comments');
    comments.setAttribute('aria-label', comments.textContent + ' on ' + article.title);
    meta.append(comments);
    card.append(link, meta);
    return card;
  }
  return link;
}

export function renderNewsArticle(root, article, {rich, date, esc, back, releaseLink}, thumbnail) {
  document.title = article.title + ' | News | Dragon Ball OCG';
  const release = releaseLink(article);
  const template = document.createElement('template');
  template.innerHTML = `<nav class="story-navigation" aria-label="News navigation">${back('/', 'Latest News')}</nav>
    <article class="story-detail" aria-labelledby="story-title">
      <h1 id="story-title" class="story-headline" tabindex="-1">${esc(article.title)}</h1>
      <div class="story-byline"><time datetime="${esc(article.created_at)}">${date(article.created_at)}</time>
        <a class="latest-author" href="/forums/#member/${encodeURIComponent(article.member_id)}">${esc(article.author)}</a></div>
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
    if (hasLead && article.id !== 4) {
      leadLink.replaceChildren(hero);
      cover.append(leadLink);
    } else cover.append(hero);
    body.before(cover);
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
  let stops = [];
  let active = 0;

  function update() {
    active = stops.reduce((nearest, stop, i) =>
      Math.abs(stop - track.scrollLeft) < Math.abs(stops[nearest] - track.scrollLeft) ? i : nearest, 0);
    previous.disabled = active === 0;
    next.disabled = active >= stops.length - 1;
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
    previous[index] && ['id','body','title','created_at','author','reply_count'].every(key=>article[key] === previous[index][key]))) return;
  const wide = matchMedia('(min-width: 1001px), (min-width: 900px) and (orientation: landscape)').matches;
  track.replaceChildren(...articles.map((article,index)=>storyCard(article, helpers, true, index === 0, index < (wide ? 3 : 2))));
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

  root.innerHTML = '<header class="latest-archive-heading"><a href="#">‹ Latest News</a><h2>All News</h2></header><div class="latest-archive-grid"></div><button class="latest-more" type="button">Load More</button><p role="status" class="latest-status"></p>';
  const grid = root.querySelector('.latest-archive-grid');
  const more = root.querySelector('.latest-more');
  const status = root.querySelector('.latest-status');
  const seen = new Set();
  let page = data.page;
  function append(batch) {
    for (const article of batch.articles) {
      if (seen.has(article.id)) continue;
      seen.add(article.id);
      grid.append(storyCard(article, {rich, date}, false));
    }
    page = batch.page;
    more.hidden = !batch.hasMore;
  }
  append(data);
  if (!seen.size) status.textContent = 'No news posts yet.';
  more.onclick = async () => {
    more.disabled = true;
    status.textContent = 'Loading…';
    try {
      const batch = await api({view:'news', page:page + 1});
      if (signal.aborted) return;
      const previous = seen.size;
      append(batch);
      status.textContent = (seen.size - previous) + ' more stories loaded.';
      grid.children[previous]?.focus({preventScroll:true});
    } catch (error) {
      status.textContent = error.message;
    } finally {
      more.disabled = false;
    }
  };
}

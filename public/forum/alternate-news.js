const art = '/assets/news/alternate/';
const storyArt = new Map([
  [3, art + 'rules-of-play.webp'],
  [4, '/assets/sets/saiyan-saga-cover-large.webp'],
  [5, '/assets/news/build-your-next-deck-v3.webp?v=39165b25a80e']
]);

const newsDate = new Intl.DateTimeFormat('en-US', {
  year:'numeric', month:'2-digit', day:'2-digit', timeZone:'UTC'
});

function storyCard(article, rich, featured) {
  // The shared post renderer already validates and escapes uploaded image URLs.
  const parsed = document.createElement('template');
  parsed.innerHTML = rich(article.body);
  const upload = parsed.content.querySelector('.forum-post-image img');
  const image = new Image();
  image.alt = '';
  image.decoding = 'async';
  image.loading = featured ? 'eager' : 'lazy';
  image.src = upload?.getAttribute('src') || storyArt.get(article.id) || '/assets/dragon-ball-online-card-back.webp';
  const link = document.createElement('a');
  link.className = 'latest-story';
  link.href = '#topic/' + article.id;
  const heading = document.createElement('h3');
  heading.textContent = article.title;
  const sourcePath = new URL(image.src).pathname;
  const deckMockup = sourcePath === '/assets/news/build-your-next-deck-v3.webp' ||
    sourcePath === '/api/forum/images/58cafd4e-c156-48fc-a53d-96b3ce890d89';
  if (deckMockup) {
    const picture = document.createElement('picture');
    picture.className = 'news-mockup mockup-feature';
    picture.append(image);
    link.append(picture);
  } else link.append(image);
  link.append(heading);
  if (featured) {
    const meta = document.createElement('div');
    meta.className = 'latest-story-meta';
    const published = article.created_at ? new Date(article.created_at) : null;
    if (published && Number.isFinite(published.getTime())) {
      const time = document.createElement('time');
      time.dateTime = published.toISOString();
      time.textContent = newsDate.format(published) + ' UTC';
      meta.append(time);
      const age = Date.now() - published.getTime();
      if (age >= 0 && age < 7 * 86400000) {
        const badge = document.createElement('span');
        badge.className = 'latest-new';
        badge.textContent = 'New';
        heading.append(' ', badge);
      }
    }
    if (article.category_name) {
      const category = document.createElement('span');
      category.className = 'latest-category';
      category.textContent = article.category_name;
      meta.append(category);
    }
    if (meta.childElementCount) link.append(meta);
  }
  return link;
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

export function renderAlternateNews(root, data, {archive, rich, api, signal}) {
  if (!archive) {
    root.replaceChildren(document.getElementById('alternate-news-home').content.cloneNode(true));
    const track = root.querySelector('.latest-track');
    track.append(...data.articles.map(article => storyCard(article, rich, true)));
    if (!track.children.length) track.textContent = 'No news posts yet.';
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
      grid.append(storyCard(article, rich, false));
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

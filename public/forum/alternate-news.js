const art = '/assets/news/alternate/';
const storyArt = new Map([
  [3, art + 'closed-rulebook.webp?v=a6d187af8de5'],
  [4, art + 'goku-raditz.webp?v=c2b4529be0f9'],
  [5, '/assets/news/build-your-next-deck-v3.webp?v=39165b25a80e']
]);

function storyCard(article, {rich, date}, featured, lead = false) {
  // The shared post renderer already validates and escapes uploaded image URLs.
  const parsed = document.createElement('template');
  parsed.innerHTML = rich(article.body);
  const upload = parsed.content.querySelector('.forum-post-image img');
  const image = new Image();
  image.alt = '';
  image.decoding = 'async';
  image.loading = lead ? 'eager' : 'lazy';
  if (lead) image.fetchPriority = 'high';
  // The approved Saiyan Saga news banner takes precedence over older post uploads for this story only.
  const source = (article.id === 4 ? storyArt.get(4) : upload?.getAttribute('src')) || storyArt.get(article.id) || '/assets/dragon-ball-online-card-back.webp';
  const sourcePath = new URL(source, document.baseURI).pathname;
  const deckMockup = sourcePath === '/assets/news/build-your-next-deck-v3.webp' ||
    sourcePath === '/api/forum/images/58cafd4e-c156-48fc-a53d-96b3ce890d89';
  if (deckMockup || sourcePath === art + 'goku-raditz.webp') {
    const name = deckMockup ? 'build-your-next-deck' : 'goku-raditz';
    const candidates = [320, 480, 640, 960].map(width => `${art}${name}-${width}.webp ${width}w`);
    candidates.push(`${source} ${deckMockup ? 1672 : 1440}w`);
    // The carousel shows three tiles on wide screens and one on narrow screens.
    image.sizes = featured
      ? '(min-width: 1001px) min(405px, 27vw), (min-width: 900px) and (orientation: landscape) 27vw, min(640px, 85vw)'
      : 'auto, min(700px, 47vw)';
    image.srcset = candidates.join(', ');
  }
  image.src = source;
  const link = document.createElement('a');
  link.className = 'latest-story';
  link.href = '#topic/' + article.id;
  const heading = document.createElement('h3');
  heading.textContent = article.title;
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

export function renderAlternateNews(root, data, {home, archive, rich, date, api, signal}) {
  if (!archive) {
    if (home) {
      home.hidden = false;
      if (home.parentNode !== root || home.nextElementSibling) root.replaceChildren(home);
    } else root.replaceChildren(document.getElementById('alternate-news-home').content.cloneNode(true));
    const track = root.querySelector('.latest-track');
    track.replaceChildren(...data.articles.map((article, index) => storyCard(article, {rich, date}, true, index === 0)));
    track.removeAttribute('aria-busy');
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

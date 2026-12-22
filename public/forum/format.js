const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MEMBER_ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const memberIdPattern = new RegExp('^' + MEMBER_ID + '$', 'i');
const IMAGE_PATH = '/api/forum/images/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
// A selected display name may contain brackets or backslashes. Its member ID,
// rather than the editable display label, identifies the tagged account.
const MENTION = '@\\[((?:\\\\[^\\r\\n]|[^\\]\\\\\\r\\n]){1,160})\\]\\(member:(' + MEMBER_ID + ')\\)';
const mentionLabel = label => label.replace(/\\([^\r\n])/g, '$1');
const escapedAt = (value, index) => {
  let slashes = 0;
  while (index > 0 && value[--index] === '\\') slashes++;
  return slashes % 2 === 1;
};
const plainMentions = value => String(value ?? '').replace(new RegExp(MENTION, 'gi'), (token, label, id, index, text) => escapedAt(text, index) || label.length > 160 ? token : '@' + mentionLabel(label));

// Protect whole code spans, selected mentions and links before formatting.
// The scan can cross lines and requires matching backtick-run lengths.
function tokenizeInline(value) {
  const original = String(value).replace(/\u0000/g, '');
  const tokens = [];
  const keep = html => '\u0000' + (tokens.push(html) - 1) + '\u0000';
  const pattern = new RegExp('(`+)|!\\[([^\\]\\n]{0,160})\\]\\((' + IMAGE_PATH + ')\\)|' + MENTION + '|\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s<>]+|\\/forums\\/#?topic\\/[1-9]\\d{0,14}(?:\\?reply=[1-9]\\d{0,14})?)\\)', 'gi');
  let text = '', cursor = 0, match;
  while ((match = pattern.exec(original))) {
    text += original.slice(cursor, match.index);
    const [token, ticks, imageLabel, imageUrl, label, memberId, linkLabel, url] = match;
    let replacement = token;
    if (ticks && !escapedAt(original, match.index)) {
      const runs = /`+/g;
      runs.lastIndex = pattern.lastIndex;
      let closing;
      while ((closing = runs.exec(original)) && closing[0].length !== ticks.length) {}
      if (closing) {
        replacement = keep('<code>' + esc(original.slice(pattern.lastIndex, closing.index)) + '</code>');
        pattern.lastIndex = closing.index + closing[0].length;
      }
    } else if (imageUrl) {
      replacement = escapedAt(original, match.index) ? keep(esc(token))
        : keep('<a class="forum-post-image" href="' + esc(imageUrl) + '" target="_blank" rel="noopener"><img src="' + esc(imageUrl) + '" alt="' + esc(imageLabel || 'Post image') + '" loading="lazy" decoding="async"></a>');
    } else if (memberId) {
      replacement = label.length <= 160 && !escapedAt(original, match.index)
        ? keep('<a class="forum-mention" href="/forums/#member/' + memberId.toLowerCase() + '">@' + esc(mentionLabel(label)) + '</a>')
        : keep(esc(token));
    } else if (url) {
      try {
        if (url.startsWith('/')) {
          replacement = keep('<a href="' + esc(url.replace('/#topic/','/topic/')) + '">' + esc(linkLabel) + '</a>');
        } else {
          const parsed = new URL(url);
          replacement = keep('<a href="' + esc(parsed.href) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(linkLabel) + '</a>');
        }
      } catch { replacement = linkLabel; }
    }
    text += replacement;
    cursor = pattern.lastIndex;
  }
  return { text: text + original.slice(cursor), tokens };
}

const formatInline = (text, tokens) => esc(text)
  .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  .replace(/\+\+([^+\n]+)\+\+/g, '<u>$1</u>')
  .replace(/\u0000(\d+)\u0000/g, (_, n) => tokens[Number(n)] || '');

function renderText(lines) {
  let html = '', group = [], quote = false;
  const flush = () => {
    if (!group.length) return;
    const { text, tokens } = tokenizeInline(group.join('\n'));
    // Consecutive quoted lines form one quotation, including its attribution.
    if (quote) {
      html += '<blockquote>' + text.split('\n').map(line => formatInline(line, tokens)).join('<br>') + '</blockquote>';
      group = [];
      return;
    }
    let list = '';
    const close = () => { if (list) { html += '</' + list + '>'; list = ''; } };
    for (const line of text.split('\n')) {
      const bullet = line.match(/^\s*[-*] (.*)$/), number = line.match(/^\s*\d+\. (.*)$/), kind = bullet ? 'ul' : number ? 'ol' : '';
      if (kind) {
        if (list !== kind) { close(); list = kind; html += '<' + kind + '>'; }
        html += '<li>' + formatInline((bullet || number)[1], tokens) + '</li>';
      } else {
        close();
        html += line ? '<div>' + formatInline(line, tokens) + '</div>' : '<br>';
      }
    }
    close();
    group = [];
  };
  for (const line of lines) {
    const quoted = /^\s*>/.test(line);
    if (quoted !== quote) { flush(); quote = quoted; }
    group.push(quoted ? line.replace(/^\s*> ?/, '') : line);
  }
  flush();
  return html;
}

function render(value) {
  const lines = String(value ?? '').replace(/\r\n?/g, '\n').split('\n');
  let html = '', pending = [], code = null, fence = '', fenceLength = 0;
  for (const line of lines) {
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (code !== null) {
      if (marker && marker[1][0] === fence && marker[1].length >= fenceLength && !marker[2].trim()) {
        html += '<pre><code>' + esc(code.join('\n')) + '</code></pre>';
        code = null;
      } else code.push(line);
    } else if (marker) {
      html += renderText(pending);
      pending = [];
      code = [];
      fence = marker[1][0];
      fenceLength = marker[1].length;
    } else pending.push(line);
  }
  if (code !== null) html += '<pre><code>' + esc(code.join('\n')) + '</code></pre>';
  return html + renderText(pending);
}

export { esc, render, plainMentions, memberIdPattern, IMAGE_PATH, MENTION, escapedAt };

// Latest is the unfiltered feed, never a category saved on a story.
export const NEWS_CATEGORIES = Object.freeze({
  'game-design': 'Game Design',
  'site-updates': 'Site Updates',
  events: 'Events'
});

const storyArt = new Map([
  [3, '/assets/news/alternate/closed-rulebook.webp?v=a6d187af8de5'],
  [4, '/assets/news/alternate/goku-raditz.webp?v=c2b4529be0f9'],
  [5, '/assets/news/build-your-next-deck-v3.webp?v=39165b25a80e']
]);

export function storyImageSource(id, upload, fallback = false) {
  // This story has an approved replacement for its original upload.
  return (id === 4 ? storyArt.get(id) : upload) || storyArt.get(id) ||
    (fallback ? '/assets/dragon-ball-online-card-back.webp' : null);
}

function summary(html) {
  const entities = {'&amp;':'&','&quot;':'"','&#39;':"'",'&lt;':'<','&gt;':'>'};
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&(?:amp|quot|#39|lt|gt);/g, s=>entities[s])
    .replace(/\s+/g, ' ').trim();
  return text.length > 180 ? text.slice(0,177).replace(/\s+\S*$/, '')+'…' : text;
}

export function topicPreview(topic, origin, path) {
  const url = new URL(path,origin);
  const body = render(topic.body);
  const description = summary(body) || topic.title;
  const upload = body.match(/<a class="forum-post-image" href="([^"]+)"/)?.[1];
  const image = Number(topic.category_id) === 4 ? storyImageSource(topic.id,upload,true) : upload || '/assets/dragon-ball-online-logo.webp';
  const canonical = esc(url.origin+url.pathname);
  const head = `<link rel="canonical" href="${canonical}"><meta name="description" content="${esc(description)}"><meta property="og:type" content="article"><meta property="og:site_name" content="Dragon Ball OCG"><meta property="og:title" content="${esc(topic.title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${esc(new URL(image,url).href)}"><meta name="twitter:card" content="summary_large_image">`;
  return {description,head};
}

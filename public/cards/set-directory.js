// Shared by the Worker and browser so set links are usable before JavaScript loads.
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function setDirectoryHTML(sets) {
  return sets.map((set, index) => {
    const image = set.cover || set.image;
    const cover = set.cover ? ' set-tile-cover' : ' set-tile-logo';
    const sizes = '(max-width:650px) 46vw, (max-width:1050px) 23vw, 260px';
    const responsive = set.cover ? ` srcset="${escapeHTML(set.cover)} 424w, ${escapeHTML(set.cover.replace('-cover.webp','-cover-large.webp'))} 848w" sizes="${sizes}"` : '';
    const artwork = image ? `<img src="${escapeHTML(image)}"${responsive} alt="" width="${set.cover?424:2277}" height="${set.cover?594:724}" loading="${index<3?'eager':'lazy'}" decoding="async">` : `<span class="set-tile-label">${escapeHTML(set.name)}</span>`;
    const count = set.comingSoon ? 'Coming soon' : `${set.count} cards`;
    return `<a class="set-tile" href="${escapeHTML(set.path)}" aria-label="${escapeHTML(set.name)}, ${count}"><span class="set-tile-art${cover}">${artwork}</span><h3>${escapeHTML(set.name)}</h3><p>${count}</p></a>`;
  }).join('');
}

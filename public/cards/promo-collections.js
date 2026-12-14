// The printed catalog retains each card's original set, number and canonical URL.
// Build the two promotional browsing collections from that catalog once per page.
import {
  browserSets, catalogRoute, comparePromoCategories, promoCategory, PROMOTIONAL_SET, setPath, setSlug
} from './card-links.js';

export const GT_PROMOTIONAL_SET = 'GT Promotional Cards';
const gtSlug = setSlug(GT_PROMOTIONAL_SET);
const gtBanner = '/assets/sets/gt-promotional-cards-logo.webp';
const gtCollection = {
  name:GT_PROMOTIONAL_SET, slug:gtSlug, path:setPath(GT_PROMOTIONAL_SET), series:'Dragon Ball GT',
  group:'promotional', cover:'/assets/sets/framed/gt-promotional-cards-cover.webp', coverHeight:445,
  image:gtBanner, gtBanner
};

export function promoDirectory(catalog) {
  const sets = browserSets(catalog);
  const gtSets = new Set(sets.filter(set=>set.series==='Dragon Ball GT').map(set=>set.name));
  const members = new Map();
  const categories = new Map([[PROMOTIONAL_SET,new Set()], [GT_PROMOTIONAL_SET,new Set()]]);
  const standaloneParents = new Map();
  let gtCount = 0;
  for (const card of catalog.filter(promoCategory).sort(comparePromoCategories)) {
    const category = promoCategory(card);
    // Kid Buu's six GT previews were distributed with Z and have Z set URLs.
    const gt = card.game==='Dragon Ball GT' || gtSets.has(card.set) || category==='GT Previews' || card.subset==='GT Preview';
    const collection = gt ? GT_PROMOTIONAL_SET : PROMOTIONAL_SET;
    if (gt) gtCount++;
    members.set(card,collection);
    categories.get(collection).add(category);
    standaloneParents.set(card.set,collection);
  }
  const directorySets = sets.flatMap(set=>{
    if (set.name!==PROMOTIONAL_SET) return [set];
    const count = members.size - gtCount;
    return count ? [{...set,count}] : [];
  });
  if (gtCount) directorySets.push({...gtCollection,count:gtCount});

  function route(pathname, search='') {
    const match = /^\/cards\/([^/.]+)\/?$/i.exec(pathname);
    if (match) {
      let slug;
      try { slug=decodeURIComponent(match[1]).toLowerCase(); } catch { return {kind:'missing'}; }
      const subset = new URLSearchParams(search).get('subset');
      const moved = slug===setSlug(PROMOTIONAL_SET) && categories.get(GT_PROMOTIONAL_SET).has(subset) && !categories.get(PROMOTIONAL_SET).has(subset);
      if (slug===gtSlug || moved) return gtCount ? {kind:'set',path:gtCollection.path,set:GT_PROMOTIONAL_SET} : {kind:'missing'};
      if (slug===setSlug(PROMOTIONAL_SET) && !categories.get(PROMOTIONAL_SET).size) return {kind:'missing'};
    }
    return catalogRoute(pathname,catalog,search);
  }
  return {
    sets:directorySets, categories, route,
    parentOf:set=>standaloneParents.get(set),
    includes:(card,set)=>!set || (categories.has(set) ? members.get(card)===set : card.set===set)
  };
}

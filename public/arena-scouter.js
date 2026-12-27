import {powerChart} from './personality-power.js';
import {catalog} from './cards/catalog.js';
const byId = new Map(catalog.map(c => [c.id, c]));

// Measured on the 1060 × 1484 Score restorations. First/last are row centers,
// highest power first. Some printings have irregular spacing in the middle.
function scoreRail(card, count) {
  const hiTech = card.rarity === 'Hi-Tech' || /-ht$/.test(card.id);
  switch (card.set) {
    case 'Saiyan Saga':
      if (hiTech) return {x:850, width:172, height:52, first:171.5, last:1202.5};
      return {x:786, width:215, height:82, first:190, last:1190};
    case 'Frieza Saga':
    case 'Trunks Saga':
      if (hiTech) return {x:809, width:188, height:50, first:180, last:1180};
      if (card.id === 'frieza-125-super-saiyan-goku') return {x:778, width:217, height:74, first:184, last:1180};
      return {x:783, width:216, height:74, first:190, last:1193};
    case 'Androids Saga':
      if (count !== 11) return;
      return {x:760, width:240, height:70, centers:[187,282,382,482,584,686,792,896,994,1094,1196]};
    case 'Babidi Saga':
      if (count === 12) return {x:771, width:257, height:68, first:176, last:1215};
      if (count === 11) return {x:771, width:257, height:75, first:176, last:1213};
      return;
    case 'Movie 7: Super Android 13':
      if (count !== 11) return;
      return {x:769, width:264, height:74, first:182, last:1214};
    case 'Cell Saga':
      if (count < 11 || count > 13) return;
      if (hiTech) {
        const [first,last] = {11:[176,1204],12:[164,1236],13:[172,1246]}[count];
        return {x:778, width:228, height:52, first, last};
      }
      if (count === 11) return {x:780, width:240, height:66, centers:[176,273,376,478,580,684,794,900,1003,1105,1208]};
      return {x:780, width:240, height:66, first:173, last:1248};
  }
}

export function scouterPosition(card, stages) {
  const chart = powerChart(card);
  const path = String(card?.image || '').split('?')[0];
  const data = byId.get(card?.id) || byId.get(path.split('/').pop().split('.')[0]);
  if (!chart || data?.templateVersion !== 3 || !Number.isInteger(stages) || stages < 0 || stages >= chart.length) return null;
  const count = chart.length, row = count - 1 - stages;
  // Use the artwork actually displayed. Original Score view falls back to V3
  // for cards without restorations, including GT composites.
  const original = /\/assets\/cards\/(?:restored|classic)\//.test(path) && scoreRail(data, count);
  let x, width, height, center;
  if (original) {
    ({x, width, height} = original);
    center = original.centers?.[row] ?? original.first + (original.last - original.first) * row / (count - 1);
  } else {
    // V3 uses a short rail. GT Backers supply exact physical numeral slots.
    const gt = data.game === 'Dragon Ball GT';
    const pitch = (gt ? 706 : 711.5) / count;
    const slot = data.gtHiTech?.render?.stageSlots?.[row];
    center = slot ? slot.y + slot.height / 2 : (gt ? 145 : 143.25) + (row + .5) * pitch;
    x = 817;
    width = 226;
    height = Math.min(54, pitch - (gt ? 6 : 10));
  }
  return {left:x / 1060 * 100, width:width / 1060 * 100, top:center / 1484 * 100,
    height:height / 1484 * 100, value:chart[stages]};
}

export function scouterHTML(card, stages) {
  const row = scouterPosition(card, stages);
  if (!row) return '';
  const tip = Math.min(2.2, row.height / 2);
  return `<svg class="personality-scouter" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Scouter: ${stages} stages above zero, power ${row.value.toLocaleString()}"><rect class="scouter-row" x="${row.left}" y="${row.top-row.height/2}" width="${row.width}" height="${row.height}" rx="0.3" fill="#69fc5426" stroke="#b1ff9a" stroke-width="0.65" vector-effect="non-scaling-stroke"/><path class="scouter-pointer" d="M108 ${row.top-tip} L103 ${row.top} L108 ${row.top+tip}Z" fill="#b1ff9a" stroke="#15271b" stroke-width="0.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

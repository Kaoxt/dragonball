import {powerChart} from './personality-power.js';
import {catalog} from './cards/catalog.js';
const byId = new Map(catalog.map(c => [c.id, c]));
// V3 stage rails run from y=148 to y=850 on the 1060 × 1484 master.
// Row count varies (including GT Backers); stage zero is always the bottom row.
export function scouterPosition(card, stages) {
  const chart = powerChart(card), data = byId.get(card?.id) || byId.get(String(card?.image || '').split('/').pop()?.split('.')[0]);
  if (!chart || !data || data.templateVersion !== 3 || !Number.isInteger(stages) || stages < 0 || stages >= chart.length) return null;
  const n = chart.length, height = 711.5 / n;
  return {top: (143.25 + (n - 1 - stages) * height + height / 2) / 1484 * 100, height: Math.min(54, height - 4) / 1484 * 100, value: chart[stages]};
}
export function scouterHTML(card, stages) {
  const row = scouterPosition(card, stages);
  if (!row) return '';
  return `<svg class="personality-scouter" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Scouter: ${stages} stages above zero, power ${row.value.toLocaleString()}"><rect class="scouter-row" x="77" y="${row.top-row.height/2}" width="21" height="${row.height}" rx="0.3" fill="#69fc5426" stroke="#b1ff9a" stroke-width="0.65" vector-effect="non-scaling-stroke"/><path class="scouter-pointer" d="M108 ${row.top-2.2} L103 ${row.top} L108 ${row.top+2.2}Z" fill="#b1ff9a" stroke="#15271b" stroke-width="0.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

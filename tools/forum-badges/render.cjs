// Run with Node, Playwright Chromium and ImageMagick. Writes the three forum badges only.
// Set CHROMIUM_PATH to use a local Chromium executable. Optional first argument keeps editable SVGs.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const texture = require('./texture.cjs');
const output = path.resolve(__dirname, '../../public/assets/news/forum-badges');
const shapes = {
B:'M0 192 V182 L39 14 L29 0 H138 Q187 0 178 43 L174 61 Q168 85 145 92 Q170 99 163 130 L159 148 Q150 192 103 192 Z M82 77 H100 Q114 77 117 64 L121 47 Q124 34 110 34 H92 Z M65 158 H86 Q99 158 102 145 L107 123 Q110 110 96 110 H76 Z',
E:'M0 192 V182 L39 14 L29 0 H163 L155 35 H94 L86 71 H142 L134 106 H78 L67 155 H119 Q131 155 143 144 L131 192 Z',
A:'M0 192 L0 181 L84 17 L74 0 H165 L174 179 L186 192 H118 L116 149 H64 L51 180 L59 192 Z M79 116 H115 L113 43 Z',
D:'M0 192 L0 182 L39 14 L29 0 H132 Q188 0 179 55 L158 145 Q146 192 100 192 Z M69 156 H87 Q100 156 104 140 L124 54 Q128 36 111 36 H97 Z',
M:'M0 192 V182 L63 15 L54 0 H126 L134 92 L171 15 L162 0 H238 L240 180 L251 192 H187 L186 84 L138 192 H91 L84 83 L50 181 L59 192 Z',
I:'M0 192 L0 182 L38 15 L28 0 H99 L60 180 L70 192 Z',
N:'M0 192 V183 L38 14 L28 0 H99 L133 83 L149 14 L139 0 H201 L159 192 H109 L70 94 L50 180 L60 192 Z',
S:'M0 192 L10 139 Q19 153 33 153 H71 Q82 153 85 143 L87 135 Q89 127 79 122 L46 106 Q22 94 28 67 L34 42 Q43 0 81 0 H157 L146 35 H102 Q89 35 87 47 L86 52 Q84 59 94 64 L125 79 Q149 90 143 116 L136 149 Q127 192 86 192 Z',
T:'M2 0 H171 L162 40 H114 L82 180 L93 192 H21 V182 L55 40 H0 L13 13 Z',
R:'M0 192 V183 L39 14 L29 0 H145 Q191 0 181 43 L173 76 Q166 107 136 115 L153 181 L166 192 H98 L86 120 H75 L61 180 L71 192 Z M82 88 H102 Q114 88 117 75 L124 48 Q127 34 113 34 H95 Z',
O:'M2 148 L24 49 Q35 0 81 0 H137 Q191 0 180 48 L158 145 Q147 192 101 192 H46 Q-8 192 2 148 Z M59 141 Q55 158 71 158 H82 Q97 158 100 142 L121 51 Q125 34 110 34 H99 Q84 34 80 51 Z'
};

// Positions use the same 192-unit cap height and optical spacing as the approved preview.
const badges = [
  ['Administrator', 1079, [0,206,396,669,774,980,1087,1273,1434,1621,1822,1989,2191]],
  ['Member', 584, [0,265,427,693,886,1044]],
  ['Moderator', 815, [0,266,466,661,822,1009,1210,1377,1579]],
];

function artwork(name, width, positions) {
  const outline = [...name.toUpperCase()].map((ch,i) =>
    `<path fill-rule="evenodd" d="${shapes[ch]}" transform="translate(${positions[i]} 0)"/>`
  ).join('');
  const transform = `translate(27.5 21) scale(${(width-55)/(positions.at(-1)+183)} ${92/192})`;
  const trim = outline.replaceAll('transform="', `clip-rule="evenodd" transform="${transform} `);
  return `<svg viewBox="0 0 ${width} 138" width="${width}" height="138" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
<title>${name}</title>
<defs><g id="face" transform="${transform}">${outline}</g><linearGradient id="paper" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fdfdfd"/><stop offset=".96" stop-color="#f4f4f4"/><stop offset="1" stop-color="#dfdfdf"/></linearGradient>
<filter id="drop" x="-.08" y="-.4" width="1.16" height="2"><feGaussianBlur stdDeviation="1.65"/></filter>
<clipPath id="trim">${trim}</clipPath></defs><g fill="#08070a" stroke-linejoin="round">
<use href="#face" y="5" stroke-width="11" stroke="#000" opacity=".9" filter="url(#drop)"/>
<use href="#face" y="4.1" stroke-width="8" stroke="#08070a"/>
<use href="#face" stroke-width="7.5" stroke="#08070a"/>
<use href="#face" fill="url(#paper)"/></g><g clip-path="url(#trim)" fill="#18181b">${texture}</g></svg>`;
}

async function render() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage();
    for (const [name, width, positions] of badges) {
      const svg = artwork(name, width, positions);
      const file = name.toLowerCase();
      if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], file+'.svg'), svg);
      await page.setViewportSize({width, height:138});
      await page.setContent('<style>body{margin:0}img{display:block}</style><img src="data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') + '">');
      await page.locator('img').evaluate(img => img.decode());
      const input = await page.screenshot({omitBackground:true});
      execFileSync('convert', ['png:-','-define','webp:lossless=true',path.join(output,file+'.webp')], {input});
    }
  } finally {
    await browser.close();
  }
}
render().catch(error => { console.error(error); process.exitCode=1; });

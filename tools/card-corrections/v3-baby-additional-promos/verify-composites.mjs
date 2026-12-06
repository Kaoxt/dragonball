import {fileURLToPath} from 'node:url';
const repo=fileURLToPath(new URL('../../../',import.meta.url));
import {chromium} from '../../../node_modules/playwright-core/index.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {catalog} from '../../../public/cards/catalog.js';
import {gtBackers} from '../../../public/cards/gt-backers.js';
import {renderGTComposite} from '../../../src/gt-composite.js';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const results=[];
const combos=[];
for(const c of catalog.filter(c=>c.gtHiTech)){if(c.number.startsWith('HT')){const found=new Map();for(const tokui of ['', 'Black','Blue','Orange','Red','Saiyan','Namekian','Freestyle'])for(const b of gtBackers.choices({personalities:[c],tokui}))found.set(b.id,{c,b,tokui});combos.push(...found.values());}else if(c.gtHiTech.character.toLowerCase()==='dr. myuu')combos.push({c,b:catalog.find(c=>c.number==='OP1'&&c.set==='Baby Saga'),tokui:''});}
try{const page=await browser.newPage();for(const {c,b,tokui} of combos){
 const resolved=gtBackers.resolve(c,b,tokui);
 for(const scale of [1,2]){
 const asset=repo+'public'+(scale===1?c.image:c.downloadImage).split('?')[0];
 const base='data:image/webp;base64,'+readFileSync(asset).toString('base64');const svg=renderGTComposite(resolved,base,scale===2);
 const slots=resolved.inherit.stages.map(i=>resolved.render.stageSlots[i]);if(resolved.inherit.pur)slots.push(resolved.render.pur);if(resolved.inherit.power)slots.push(resolved.render.power);
 const check=await page.evaluate(async({base,svg,scale,slots})=>{
  const image=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});
  const a=await image(base),b=await image('data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(svg))));const width=1060*scale,height=1484*scale;
  const pixels=im=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,width,height);return ctx.getImageData(0,0,width,height).data;};
  const old=pixels(a),now=pixels(b);let changed=0,outside=0;const bySlot=slots.map(()=>0);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;if(old[i]===now[i]&&old[i+1]===now[i+1]&&old[i+2]===now[i+2]&&old[i+3]===now[i+3])continue;changed++;const s=slots.findIndex(s=>x>=Math.floor(s.x*scale)-1&&x<=Math.ceil((s.x+s.width)*scale)+1&&y>=Math.floor(s.y*scale)-1&&y<=Math.ceil((s.y+s.height)*scale)+1);if(s<0)outside++;else bySlot[s]++;}
  return {width,height,changed,outside,bySlot};
 },{base,svg,scale,slots});
 assert.equal(check.outside,0,c.id+' scale '+scale);assert.ok(check.changed>0);assert.ok(check.bySlot.every(n=>n>0));results.push({id:c.id,backer:b.id,tokui,scale,...check});
 }
} }finally{await browser.close();}
writeFileSync(new URL('./composite-verification.json',import.meta.url),JSON.stringify({combinations:combos.length,compositions:results.length,allProtectedPixelsUnchanged:true,results},null,2)+'\n');console.log('Verified '+results.length+' native compositions; every changed pixel stays inside inherited stage/PUR slots.');

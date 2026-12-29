import {encodeDeck,decodeDeck} from './deck-code.js?v=20261228-avatars';
import {count,deckSize} from './store.js';

const $=id=>document.getElementById(id);
function drawDragonBall(ctx,x,y,r){
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(r,r);
 const glass=ctx.createRadialGradient(-.36,-.44,.06,0,0,1);
 glass.addColorStop(0,'#fff492');
 glass.addColorStop(.45,'#ffc32e');
 glass.addColorStop(.83,'#ff8806');
 glass.addColorStop(1,'#d64904');
 ctx.beginPath();
 ctx.arc(0,0,1,0,2*Math.PI);
 ctx.fillStyle=glass;
 ctx.fill();
 ctx.lineWidth=.045;
 ctx.strokeStyle='#912006';
 ctx.stroke();
 ctx.fillStyle='#b5160c';
 for(const u of [-.32,.32])for(const v of [-.29,.29]){
  ctx.beginPath();
  for(let i=0;i<10;i++){
   const a=i*Math.PI/5,dist=i%2?.12:.265;
   ctx.lineTo(u+Math.sin(a)*dist,v-Math.cos(a)*dist);
  }
  ctx.closePath();
  ctx.fill();
 }
 ctx.fillStyle='#fff9d5';
 ctx.beginPath();
 ctx.ellipse(-.42,-.62,.25,.086,-.57,0,2*Math.PI);
 ctx.fill();
 ctx.restore();
}

export async function drawDeckQR(deck){
 const [{default:qrcode},code]=await Promise.all([import('./vendor/qrcode.js'),encodeDeck(deck)]);
 // Extra redundancy for the center mark. Retain the original capacity for large codes.
 const qr=qrcode(0,code.length<=1600?'Q':'M');
 qr.addData(code,'Byte');
 qr.make();
 const modules=qr.getModuleCount(),grid=modules+8,scale=Math.floor(940/grid);
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=grid*scale;
 canvas.dataset.qrGrid=String(grid);
 const ctx=canvas.getContext('2d');
 ctx.scale(scale,scale);
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,grid,grid);
 ctx.translate(4,4);
 const ink=ctx.createLinearGradient(0,0,modules*.35,modules);
 ink.addColorStop(0,'#ae3805');
 ink.addColorStop(.5,'#910d23');
 ink.addColorStop(1,'#370f28');
 ctx.fillStyle=ink;
 const last=modules-7;
 for(let y=0;y<modules;y++)for(let x=0;x<modules;x++){
  if((y<7&&(x<7||x>=last))||(y>=last&&x<7)||!qr.isDark(y,x))continue;
  ctx.beginPath();
  ctx.roundRect(x,y,1,1,.36);
  ctx.fill();
 }
 // Preserve the 1:1:3:1:1 finder pattern and four blank modules around the code.
 for(const [x,y] of [[0,0],[last,0],[0,last]]){
  for(let i=0;i<3;i++){
   ctx.beginPath();
   ctx.roundRect(x+i,y+i,7-2*i,7-2*i,[1.4,.75,.5][i]);
   ctx.fillStyle=i===1?'white':ink;
   ctx.fill();
  }
 }
 const mid=modules/2,r=modules*.074;
 ctx.beginPath();
 ctx.arc(mid,mid,r+1.1,0,2*Math.PI);
 ctx.fillStyle='white';
 ctx.fill();
 drawDragonBall(ctx,mid,mid,r);
 return canvas;
}

export async function drawDeckImage(deck){
 const qr=await drawDeckQR(deck);
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1500;
 const ctx=canvas.getContext('2d');
 const bg=ctx.createLinearGradient(0,0,1080,1500);bg.addColorStop(0,'#431423');bg.addColorStop(.5,'#160e13');bg.addColorStop(1,'#271019');ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1500);
 ctx.strokeStyle='#98354d';ctx.lineWidth=3;ctx.strokeRect(25,25,1030,1450);
 ctx.textAlign='center';ctx.fillStyle='#ed9aab';ctx.font='600 24px sans-serif';ctx.fillText('DRAGON BALL ONLINE',540,95);
 ctx.fillStyle='#fff';ctx.font='900 italic 70px sans-serif';ctx.fillText('DECK TRANSMISSION',540,183,960);
 ctx.fillStyle='#ffba55';ctx.font='600 26px sans-serif';ctx.fillText('BUILD • SHARE • BATTLE',540,237);
 ctx.fillStyle='#fff';ctx.font='bold 42px sans-serif';ctx.fillText(deck.name||'Untitled deck',540,326,930);
 ctx.fillStyle='#dbc5cd';ctx.font='25px sans-serif';ctx.fillText(`${deckSize(deck)} cards · ${count(deck.senseiDeck)} Sensei Deck · ${deck.tokui||'No Tokui-Waza'}`,540,379,930);
 if(deck.backer)ctx.fillText(`GT Backer · ${deck.backer.name} · ${deck.backer.set} #${deck.backer.number}`,540,419,930);
 ctx.drawImage(qr,Math.floor((1080-qr.width)/2),447);
 ctx.fillStyle='#fff';ctx.font='24px sans-serif';ctx.fillText('Import deck image at dragonballocg.com/decks',540,1432);
 return canvas;
}

export function setupDeckImages({catalog,getDeck,onImport}){
 let pending=null,downloadURL=null,generation=0;
 const dialog=$('deck-image-dialog'),status=$('deck-image-status'),preview=$('deck-image-preview');
 function clear(){generation++;pending=null;if(downloadURL)URL.revokeObjectURL(downloadURL);downloadURL=null;preview.replaceChildren();$('download-deck-image').hidden=true;$('confirm-image-import').hidden=true;}
 function open(title){clear();$('deck-image-title').textContent=title;status.textContent='';if(!dialog.open)dialog.showModal();return generation;}
 dialog.addEventListener('close',clear);$('close-deck-image').onclick=()=>dialog.close();
 $('export-deck-image').onclick=async()=>{
  const token=open('Export deck image');status.textContent='Creating your deck image…';
  try{const deck=structuredClone(getDeck()),canvas=await drawDeckImage(deck);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(token!==generation)return;if(!blob)throw Error('Unable to create image. Please try again.');downloadURL=URL.createObjectURL(blob);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Import code for ${deck.name}`);preview.append(canvas);const link=$('download-deck-image');link.href=downloadURL;link.download=(deck.name.replace(/[^a-z0-9_-]+/gi,'-')||'deck')+'-dragonball.png';link.hidden=false;status.textContent='This image contains a copy of your deck. Anyone you send it to can import it. Your visibility setting stays unchanged.';}catch(e){if(token===generation)status.textContent=e.message||'Unable to create the image.';}
 };
 function showCopy(imported){
   pending=imported;
   const title=document.createElement('h3');title.textContent=imported.name;const detail=document.createElement('p');detail.textContent=`${deckSize(imported)} cards · ${count(imported.senseiDeck)} Sensei Deck · ${imported.tokui||'No Tokui-Waza'}`;preview.append(title,detail);
   if(imported.backer){
    const backer=document.createElement('p');
    backer.textContent=`GT Backer · ${imported.backer.name} · ${imported.backer.set} #${imported.backer.number}`;
    preview.append(backer);
   }
   status.textContent='Save this as a new private deck? Your existing decks will be kept. Review deck checks after importing.';$('confirm-image-import').hidden=false;
 }
 // Both the PNG and the shortcut pass through the same catalog checks,
 // create a new private ID and require explicit confirmation before saving.
 async function previewSharedCopy(id){
  const token=open('Add to My Decks');
  status.textContent='Loading shared deck…';
  try{
   const {fetchSharedDeck}=await import('./public-qr.js?v=20261228-avatars');
   const source=await fetchSharedDeck(id);
   const imported=await decodeDeck(await encodeDeck(source),catalog);
   if(token===generation)showCopy(imported);
  }catch(e){if(token===generation)status.textContent=e.message||'Unable to load the shared deck.';}
 }
 $('import-deck-image').onclick=()=>$('deck-image-file').click();
 $('deck-image-file').onchange=async event=>{
  const file=event.target.files[0];event.target.value='';if(!file)return;
  const token=open('Import deck image');status.textContent='Reading deck code…';let image;
  try{
   if(file.size>15*1024*1024||!file.type.startsWith('image/'))throw Error('Choose an image smaller than 15 MB.');
   const {default:jsQR}=await import('./vendor/jsQR.js');image=await createImageBitmap(file);
   if(image.width*image.height>40000000)throw Error('This image is too large. Upload the original deck export or a smaller screenshot.');
   let code;const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   for(const max of [2000,1200,800]){const ratio=Math.min(1,max/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);code=jsQR(pixels.data,pixels.width,pixels.height);if(code)break;await new Promise(resolve=>setTimeout(resolve,0));if(token!==generation)return;}
   if(!code)throw Error('No deck code found. Upload the original exported image, with the entire code visible.');
   const imported=await decodeDeck(code.data,catalog);if(token!==generation)return;showCopy(imported);
  }catch(e){if(token===generation)status.textContent=e.message||'Unable to read this image. Try a PNG or JPEG deck export.';}finally{image?.close();}
 };
 $('confirm-image-import').onclick=()=>{if(!pending)return;try{onImport(pending);dialog.close();}catch(e){status.textContent=e.message;}};
 return {previewSharedCopy};
}

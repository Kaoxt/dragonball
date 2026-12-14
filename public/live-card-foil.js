import {prepareSilver, drawSilver} from './silver-foil.js';

function reflectionStrength(x = 0, y = 0) {
  // The 30-degree viewer reaches its full silver finish at 2.1 degrees.
  const t = Math.min(1, Math.hypot(x, y) / 0.07);
  return 0.22 + 0.78 * t * t * (3 - 2 * t);
}

export function createLiveFoil(image, effects) {
  const doc = image.ownerDocument;
  const canvas = doc.createElement('canvas');
  canvas.className = 'card-silver-foil';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  const context = canvas.getContext?.('2d');
  if (!context) return {refresh() {}, reflect() {}, clear() {}};
  effects.append(canvas);
  let key = '', version = 0, plate, frame, pending = 0, lastPaint = -Infinity;
  let currentX = 0, currentY = 0, drawnX, drawnY;
  function clear() {
    version++;
    key = ''; plate = frame = null; canvas.hidden = true;
    if (pending) cancelAnimationFrame(pending);
    pending = 0; drawnX = drawnY = undefined;
  }
  function paint() {
    if (!plate || effects.hidden || doc.hidden) return;
    if (currentX === drawnX && currentY === drawnY) return;
    drawSilver(plate, frame.data, currentX, currentY, true);
    canvas.style.opacity = reflectionStrength(currentX, currentY);
    context.putImageData(frame,0,0);
    drawnX=currentX; drawnY=currentY; lastPaint=performance.now(); canvas.hidden=false;
  }
  function tick(time) {
    pending=0;
    if (!plate || effects.hidden || doc.hidden) return;
    if (time-lastPaint < 32) { pending=requestAnimationFrame(tick); return; }
    paint();
  }
  function reflect(x=0,y=0) {
    currentX=x; currentY=y;
    if (!plate || effects.hidden || doc.hidden) return;
    if (!x && !y) {
      if (pending) cancelAnimationFrame(pending);
      pending=0; paint();
    } else if (!pending && (drawnX!==x || drawnY!==y)) pending=requestAnimationFrame(tick);
  }
  async function refresh(card) {
    if (card.image === key) return;
    clear(); key=card.image;
    const token=version;
    try {
      const source=new Image(); source.src=card.image;
      await source.decode();
      if (token!==version) return;
      const width=Math.min(640,source.naturalWidth);
      const height=Math.round(width*source.naturalHeight/source.naturalWidth);
      canvas.width=width; canvas.height=height;
      context.drawImage(source,0,0,width,height);
      frame=context.getImageData(0,0,width,height);
      plate=prepareSilver(card,frame.data.slice(),width,height);
      paint();
    } catch { if (token===version) clear(); }
  }
  return {refresh, reflect, clear};
}

// PNG chunks allow the download to be encoded incrementally. A mobile browser
// only holds the decoded source and a small strip, even for a lossless master.
const crcTable = Uint32Array.from({length:256}, (_, value) => {
  for (let bit=0; bit<8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function pngChunk(name, data) {
  const type = new TextEncoder().encode(name);
  const length = new Uint8Array(4), checksum = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0,data.length);
  let crc = 0xffffffff;
  for (const bytes of [type,data]) {
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  }
  new DataView(checksum.buffer).setUint32(0,~crc);
  return new Blob([length,type,data,checksum]);
}

export async function silverDownload(card, x, y) {
  const source = new Image();
  source.src = card.downloadImage || card.image;
  await source.decode();
  const width = source.naturalWidth, height = source.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.min(height,32);
  const context = canvas.getContext('2d',{willReadFrequently:true});
  const compression = new CompressionStream('deflate');
  const compressed = new Response(compression.readable).arrayBuffer();
  const writer = compression.writable.getWriter();
  const stride = width*4;
  const strength = reflectionStrength(x, y);
  const reflected = strength < 1 ? new Uint8ClampedArray(stride * canvas.height) : null;
  let plate;
  try {
    for (let row=0; row<height; row+=canvas.height) {
      const rows = Math.min(canvas.height,height-row);
      context.clearRect(0,0,width,rows);
      context.drawImage(source,0,row,width,rows,0,0,width,rows);
      const strip = context.getImageData(0,0,width,rows);
      plate = prepareSilver(card,strip.data,width,height,row,plate);
      drawSilver(plate,reflected ?? strip.data,x,y);
      if (reflected) {
        // Composite over the original print just as the viewer does with canvas opacity.
        for (let i = 0; i < strip.data.length; i++) {
          strip.data[i] += strength * (reflected[i] - strip.data[i]);
        }
      }
      const scanlines = new Uint8Array((stride+1)*rows);
      for (let line=0;line<rows;line++) {
        const start = line*stride, target = line*(stride+1);
        scanlines[target] = 1; // PNG Sub filter on four-byte RGBA pixels.
        for (let i=0;i<stride;i++) {
          scanlines[target+1+i] = strip.data[start+i] - (i<4 ? 0 : strip.data[start+i-4]);
        }
      }
      await writer.write(scanlines);
      if (row%256===0) await new Promise(resolve=>setTimeout(resolve,0));
    }
    await writer.close();
  } catch (error) {
    await writer.abort(error).catch(()=>{});
    await compressed.catch(()=>{});
    throw error;
  }
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0,width); view.setUint32(4,height); header[8]=8; header[9]=6;
  return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]), pngChunk('IHDR',header),
    pngChunk('IDAT',new Uint8Array(await compressed)),pngChunk('IEND',new Uint8Array())],{type:'image/png'});
}

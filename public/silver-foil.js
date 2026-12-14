// The silver demo's neutral light, brushed frame, clear artwork coating and
// stamped ink. Coordinates are relative to the printed V3 face, on both series.
const unit = n => Math.max(0, Math.min(1, n));
const bell = n => Math.exp(-n * n);
const smooth = (a, b, n) => { const t = unit((n - a) / (b - a)); return t * t * (3 - 2 * t); };
const MATTE = 0, ART = 1, FRAME = 2, LETTER = 3, EMBLEM = 4;
const resolution = 2048;
const range = 4 * resolution;
const light = (fn) => Float32Array.from({length: range + 1}, (_, i) => fn(i / resolution - 2));
const index = n => Math.max(0, Math.min(range, Math.round((n + 2) * resolution)));
const band = light(r => bell(r * 2.75)), shine = light(r => bell((r - .18) * 9.3));
const streak = light(r => bell((r - .09) * 22)), secondary = light(r => bell((r + .5) * 5.4));
const broad = light(r => bell((r + .04) * 5.4)), narrow = light(r => bell((r + .035) * 14));
const shadow = light(r => bell((r - .22) * 6)), wide = light(r => bell(r * 2.8)), gleam = light(r => bell(r * 8.8));
const letter = light(n => {
  const d = Math.abs(n - Math.round(n));
  return 151 + 54 * bell(d * 3.8) + 64 * bell(d * 15);
});

// Use the existing type's printed layout. Separate the Sensei badge from the
// paper beneath it, and pick up colored ink and white letters independently.
export function prepareSilver(card, pixels, width, fullHeight, firstRow = 0, reuse = {}) {
  const count = pixels.length / 4, rows = count / width;
  const type = reuse.type || new Uint8Array(count), strength = reuse.strength || new Float32Array(count);
  const phase = reuse.phase || new Float32Array(count);
  type.fill(MATTE,0,count);
  const relief = reuse.relief || new Float32Array(count), texture = reuse.texture || new Float32Array(count);
  const personality = /personality/i.test(card.type), sensei = card.type === 'Sensei';
  for (let y = 0, p = 0; y < rows; y++) {
    const v = (firstRow + y + .5) / fullHeight, Y = v * 1484;
    for (let x = 0; x < width; x++, p++) {
      const u = (x + .5) / width, X = u * 1060, i = p * 4;
      const r = pixels[i], g = pixels[i+1], b = pixels[i+2], luma = .24*r + .54*g + .22*b;
      const low = Math.min(r,g,b), high = Math.max(r,g,b);
      const medallion = sensei && ((X-906)/263)**2 + ((Y-1038)/263)**2 < 1;
      // Native beveled rules panel (50,970 ... 1032,1334).
      const inset = Math.max(0, 994-Y, Y-1309);
      if (Y >= 970 && Y <= 1334 && X >= 27+inset && X <= 1032-inset && !medallion) continue;
      const artwork = Y >= 146 && Y < 850 && X > 14 && X < (personality ? 811 : 1046);
      const styleSymbol = !personality && !sensei && X > 20 && X < 165 && Y > 840 && Y < 975;
      const footerLogo = X > 100 && X < 325 && Y > 1365 && Y < 1455;
      const rarityBall = X > 735 && X < 877 && Y > 1375 && Y < 1444 && r-b > 30;
      const etched = u*514*.127 + v*720*.104 + .85*Math.sin(u*514*.034+v*720*.022) + .13*Math.sin(v*720*.05);
      const groove = (.5 + .5*Math.cos(2*Math.PI*etched))**6;
      const seed = (Math.floor(X)*.06711056 + Math.floor(Y)*.00583715) % 1;
      const grain = (52.9829189*seed) % 1;
      texture[p] = (grain-.48)*17 + (groove-.3)*17;
      if (medallion || styleSymbol || footerLogo || rarityBall) {
        const colored = smooth(12,75,high-low)*smooth(40,145,high);
        const metallic = Math.max(colored, smooth(98,205,low));
        if (metallic > .035) {
          type[p] = EMBLEM; strength[p] = metallic;
          const cx = medallion ? 906 : styleSymbol ? 90 : footerLogo ? 212 : 815;
          const span = medallion ? 526 : styleSymbol ? 134 : footerLogo ? 150 : 58;
          phase[p] = (X-cx)/span + .14*(v-.5);
          continue;
        }
        if (medallion && Y >= 970 && Y <= 1334) continue;
      }
      const stage = personality && X >= 811 && Y >= 146 && Y < 850;
      const stampArea = Y < 146 || (Y >= 850 && Y < 970) || stage || (Y > 1370 && Y < 1454);
      const ink = stampArea ? smooth(96,222,low) * (1-smooth(20,78,high-low)) : 0;
      if (ink > .06) {
        type[p] = LETTER; strength[p] = ink;
        phase[p] = 1.48*u + .74*v;
        relief[p] = v > .58 ? 190 : 142;
      } else if (artwork) {
        type[p] = ART; strength[p] = smooth(18,86,luma)*.94;
        phase[p] = .09*Math.sin(5.1*u+3.2*v) + .045*Math.sin(5*v-4*u) + .09*(luma/255-.5);
        relief[p] = groove;
      } else {
        type[p] = FRAME; strength[p] = .25+.61*smooth(7,125,luma);
        relief[p] = groove;
      }
    }
  }
  return {pixels, width, fullHeight, firstRow, rows, type, strength, phase, relief, texture};
}

export function drawSilver(plate, out, tiltX = 0, tiltY = 0, overlay = false) {
  const {pixels,width,fullHeight,firstRow,rows,type,strength,phase,relief,texture} = plate;
  // The viewer's normalized pointer travel corresponds to 30 degrees of tilt.
  const yaw = tiltX*Math.PI/6, pitch = tiltY*Math.PI/6;
  const offset = -.48-.95*(.98*yaw+.43*pitch);
  const flashX = Float32Array.from({length:width}, (_,x) => bell(((x+.5)/width-.75-3.3*yaw)*3.6));
  for (let y = 0, p = 0; y < rows; y++) {
    const v = (firstRow+y+.5)/fullHeight, base = .27*v+offset;
    const spot = bell((v-.13-2.3*pitch)*5.3);
    for (let x = 0; x < width; x++, p++) {
      const i = p*4, ray = .78*(x+.5)/width+base, flash = flashX[x]*spot;
      const coat = strength[p];
      let scale = 1, neutral = 0;
      switch (type[p]) {
        case ART: {
          const k = index(ray+phase[p]);
          const reflection = .13*broad[k]+.36*narrow[k]+.14*flash+.025*relief[p]*narrow[k];
          scale += coat*((.91-.14*shadow[k]+.08*broad[k])*(1-reflection)-1);
          neutral = coat*253*reflection;
          break;
        }
        case FRAME: {
          const k = index(ray), coverage = coat*(.28+.32*band[k]+.18*shine[k]+.12*flash);
          const metal = 45+120*band[k]+48*shine[k]+24*secondary[k]+54*flash+.9*texture[p];
          scale = 1-coverage;
          neutral = coverage*(metal+30*streak[k]+11*relief[p]*shine[k]);
          break;
        }
        case EMBLEM: {
          const k = index(phase[p]-1.62*yaw-.91*pitch);
          const reflection = .14*wide[k]+.56*gleam[k];
          scale += coat*((.78+.2*wide[k])*(1-reflection)-1);
          neutral = coat*(252*reflection+13*wide[k]);
          break;
        }
        case LETTER: {
          const n = phase[p]+2.28*yaw+1.15*pitch;
          scale = 1-coat;
          neutral = coat*Math.min(255,Math.max(relief[p],letter[index(n-Math.round(n))]+7));
          break;
        }
      }
      out[i]=pixels[i]*scale+neutral;
      out[i+1]=pixels[i+1]*scale+neutral;
      out[i+2]=pixels[i+2]*scale+neutral;
      out[i+3]=overlay && type[p]===MATTE ? 0 : pixels[i+3];
    }
  }
}

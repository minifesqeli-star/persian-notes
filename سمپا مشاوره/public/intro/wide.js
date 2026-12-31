// Lay out the page in paper coordinates, preserving angles and stroke weights.
// Only the interval between the headline and controls carries moving foreground.
const definitions = `
  <pattern id="wi-dots" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
    <circle cx="2.5" cy="2.5" r="1.05" fill="var(--wi-print)"/>
  </pattern>
  <pattern id="wi-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
    <path d="M1 0V6" stroke="var(--wi-print)" stroke-width="1.6"/>
  </pattern>`;

function cloud(x, y, size) {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    <g class="wi-cloud">
      <path d="M-94 0Q-89-32-53-31C-52-77 20-88 30-34Q67-48 83 0Z" fill="var(--wi-cloud)" stroke="var(--wi-rule)" stroke-width="2"/>
      <path d="M-94 0Q-89-32-53-31Q-43-30-35-21Q-63-25-72-10H77L83 0Z" fill="url(#wi-dots)" opacity=".6"/>
      <path d="M-114 0H107M37 10H78M88 10h14" class="wi-rule" stroke-width="2"/>
    </g>
  </g>`;
}

// The flight, drawn line and checkpoint positions use the same path.
function journey({w, top, band}) {
  const pitch = w / 4;
  const stationScale = Math.min(1, pitch / 138);
  const cloudScale = Math.min(1, pitch / 168);
  const rise = band * .235;
  const floor = top + band * .868;
  const radius = Math.min(87, pitch * .22);
  let path = 'M0 ' + floor;
  for (let i=1; i<=3; i++) {
    const x = i * pitch, y = floor - i * rise;
    path += ` H${x-radius} C${x+radius*.28} ${y+rise} ${x-radius*.28} ${y} ${x+radius} ${y}`;
  }
  // Let the tail clear the right edge before the next page arrives.
  path += ' H' + (w + 190);
  const duration = Math.min(5.2, 4.6 * (1 + 190/w));
  const stations = Array.from({length:4}, (_,i)=>{
    const x = (i+.5) * pitch, y = floor - i*rise;
    return `<g class="wi-stop" transform="translate(${x} ${y}) scale(${stationScale})">
      <circle r="39" fill="none" stroke="var(--wi-violet)" stroke-width="1.6" opacity=".29"/>
      <circle r="24" fill="var(--intro-bg)" stroke="var(--wi-violet)" stroke-width="4"/>
      <circle r="8" fill="var(--wi-violet)"/>
      <circle class="wi-pulse" r="29" stroke="var(--wi-violet)" stroke-width="2" fill="none" opacity="0"/>
      <g class="wi-date">
        <circle r="23" fill="#dcfa69" stroke="#432054" stroke-width="4"/>
        <path d="M-10 0l7 7 14-15" class="wi-mark" stroke-width="4.5"/>
      </g>
    </g>`;
  }).join('');
  const art = `
    ${cloud(w*.08, top+band*.32, 1.48*cloudScale)}
    ${cloud(w*.298, top+band*.21, .61*cloudScale)}
    ${cloud(w*.732, top+band*.91, .82*cloudScale)}
    ${cloud(w*.997, top+band*.79, 1.8*cloudScale)}
    <g fill="none" stroke-linecap="round">
      <path d="${path}" stroke="var(--wi-mist)" stroke-width="123"/>
      <path d="${path}" stroke="url(#wi-dots)" stroke-width="123" opacity=".44"/>
      <path d="${path}" stroke="var(--wi-mist)" stroke-width="92"/>
      <path d="${path}" stroke="var(--wi-rule)" stroke-width="4" stroke-dasharray="4 11"/>
      <path d="${path}" class="wi-route" style="--flight:${duration}s" pathLength="1" stroke="var(--wi-violet)" stroke-width="5"/>
    </g>
    ${stations}
    <g class="wi-plane" transform="translate(${pitch*1.78} ${floor-rise})">
      <g transform="translate(0 -14) rotate(-9)" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-74-52L93 0-51 64-40 13-65 29-43-7Z" fill="var(--wi-deep)" opacity=".16" transform="translate(3 9)"/>
        <path d="M-88-22h-30m42 45h-27" stroke="var(--wi-violet)" stroke-width="4"/>
        <g stroke="#331547" stroke-width="4">
          <path d="M-74-52L93 0-43-7Z" fill="#fffdfb"/>
          <path d="M-43-7L93 0-65 29Z" fill="#9351bb"/>
          <path d="M-65 29L-29 5 93 0Z" fill="#48205f"/>
          <path d="M-29 5L93 0-51 64Z" fill="#dcfa69"/>
        </g>
        <path d="M-26 8L74 2-36 37Z" fill="url(#wi-hatch)" opacity=".5"/>
        <path d="M-55-39L-10-25" stroke="#ba91da" stroke-width="3"/>
      </g>
    </g>`;

  function play(root) {
    const route = root.querySelector(".wi-route");
    const length = route.getTotalLength();
    const climb = (length - w - 190) / 3;
    root.querySelectorAll(".wi-stop").forEach((stop,i)=>{
      const distance = (i+.5)*pitch + i*climb;
      stop.style.setProperty("--delay", (duration*distance/length + .13) + "s");
    });

    // Bank across a wingspan instead of snapping to the tangent at a bend.
    // Sample once per layout; the browser interpolates the flight.
    const count = Math.min(200, Math.ceil(length/12));
    const poses = Array.from({length:count+1},(_,i)=>{
      const at = length*i/count;
      const {x,y} = route.getPointAtLength(at);
      const a = route.getPointAtLength(Math.max(0,at-65));
      const b = route.getPointAtLength(Math.min(length,at+65));
      const bank = Math.atan2(b.y-a.y, b.x-a.x) * .75;
      return {transform:`translate(${x}px,${y}px) rotate(${bank}rad)`};
    });
    root.querySelector(".wi-plane").animate(poses, {duration:duration*1000,fill:"both"});
  }
  return {art,play};
}

// A continuous weekly planner. One set of points positions the pencil nib
// and draws its ink, including the lifts between consecutive marks.
function calendar({w, top, band}) {
  const days = ['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];
  const stride = Math.min(w/7.9, band*.48);
  const height = w<700 ? Math.min(band*.80, stride*5.7) : Math.min(band*.68, stride*4.4);
  const header = Math.min(78,height*.3);
  const rows = Math.max(1,Math.min(3,Math.floor((height-header)/122)));
  const active = Math.floor(rows/2);
  const row = (height-header)/rows;
  const tileScale = Math.min(1,stride/112,row/110);
  const half = 43*tileScale;
  const rx = 18*tileScale;
  const angle = -Math.min(3.4, band*9/w);
  const x = i => w/2 + (3-i)*stride;
  const start = top + band*.54 - height/2;
  const nib = header + row*(active+.5);
  // Reserve the entire pencil silhouette, including the raised eraser
  // on the highest corner of the rotated sheet.
  const clearance = start-top+nib-67-w*Math.sin(-angle*Math.PI/180)/2;
  const pencilScale = Math.max(.22,Math.min(1.05,clearance/237,tileScale*1.35));
  const tick = [[-32,-2],[-10,19],[36,-30]].map(([x,y])=>[x*tileScale,y*tileScale]);
  const check = tick.map(([a,b])=>[a,b].join(' ')).join('L');
  const step = .84;
  const positions = [];
  function move(second, px, py) {
    positions.push({offset:second/5.2, transform:`translate(${px}px,${py}px)`});
  }
  move(0, x(0)+26, nib-24);
  const tiles = days.map((day,i)=>{
    const delay = .49 + step*i;
    if(i<5) {
      // Distances along the two segments are in the ratio 31:67.
      tick.forEach(([a,b],j)=>move(delay+[0,.107,.34][j], x(i)+a,nib+b));
      if(i<4) move(delay+.59, x(i)-stride*.46, nib-50);
    }
    const extra = Array.from({length:rows},(_,j)=>{
      if (j === active) return '';
      return `<g transform="translate(0 ${header+row*(j+.5)})">
        <rect x="${-half}" y="${-half}" width="${2*half}" height="${2*half}" rx="${rx}" fill="var(--wi-mist)"/>
        ${j<active?`<path d="${i===2 || i===5?'M-14 0h28':'M'+check}" fill="none" stroke="var(--wi-print)" stroke-width="${8*tileScale}" stroke-linecap="round" stroke-linejoin="round"/>`:''}
      </g>`;
    }).join('');
    return `<g transform="translate(${x(i)} 0)">
      ${extra}
      <path d="M${-stride/2} 0v${height}" class="wi-rule" stroke-width="1.6"/>
      <text y="${header*.74}" text-anchor="middle" fill="var(--wi-ink)" font-family="Sahel" font-weight="700" font-size="${Math.min(22,stride*.19)}">${day}</text>
      <g transform="translate(0 ${nib})">
        <rect x="${-half}" y="${-half}" width="${2*half}" height="${2*half}" rx="${rx}" fill="var(--wi-mist)" stroke="var(--wi-rule)" stroke-width="2"/>
        ${i<5?`<rect class="wi-date" style="--delay:${delay-.26}s" x="${-half}" y="${-half}" width="${2*half}" height="${2*half}" rx="${rx}" fill="#dcfa69"/>
        <path d="M${check}" pathLength="1" class="wi-mark wi-tick" stroke-width="${9*tileScale}" style="--delay:${delay}s"/>`:''}
      </g>
    </g>`;
  }).join('');
  move(4.62,x(4)+66,nib-64);
  move(5.2,x(4)+71,nib-67);
  const spine = days.map((_,i)=>[-1,1].map(side=>`<g transform="translate(${x(i)+side*8*tileScale} 0) scale(${tileScale})">
    <circle cy="17" r="7" fill="var(--wi-deep)"/>
    <path d="M0 17V-9C0-39 16-30 16-4" stroke="var(--wi-ink)" fill="none" stroke-width="8" stroke-linecap="round"/>
    <path d="M-1 14V-9Q-1-24 8-24" stroke="var(--wi-lilac)" fill="none" stroke-width="2.4" stroke-linecap="round"/>
  </g>`).join('')).join('');
  const art = `
    <g transform="translate(0 ${start}) rotate(${angle} ${w/2} ${height/2})">
      <rect x="-60" y="12" width="${w+120}" height="${height+10}" fill="url(#wi-hatch)" opacity=".6"/>
      <rect x="-60" y="8" width="${w+120}" height="${height}" fill="var(--wi-lilac)" stroke="var(--wi-print)" stroke-width="2"/>
      <rect x="-60" width="${w+120}" height="${height}" fill="var(--wi-paper)" stroke="var(--wi-print)" stroke-width="2.5"/>
      <path d="M-60 ${header}h${w+120}M${x(0)+stride/2} 0v${height}" class="wi-rule" stroke-width="2"/>
      ${spine}${tiles}
      <g class="wi-pencil" transform="translate(${x(4)+71} ${nib-67})">
        <g transform="rotate(${w<700?-30:34}) scale(${pencilScale})" stroke="#331547" stroke-width="3" stroke-linejoin="round">
          <path d="M3 4L-15-41V-245Q-15-256-4-256H16Q27-256 27-245V-41Z" transform="translate(8 4)" fill="#391852" stroke="none" opacity=".14"/>
          <path d="M0 0L-21-46V-227H21V-46Z" fill="#ffe1b6"/>
          <path d="M-21-222H21V-46L10-53 0-46-11-53-21-46Z" fill="#a96eda"/>
          <path d="M9-220H21V-46L10-53Z" fill="#6c2f96" stroke="none"/>
          <path d="M-10-220V-53" stroke="#e8caff" stroke-width="4"/>
          <path d="M-21-215V-246Q-21-258-8-258H8Q21-258 21-246V-215Z" fill="#dcfa69"/>
          <path d="M-22-231H22V-210H-22Z" fill="#f3e7fb"/>
          <path d="M-22-221H22M-6-14H6L0 0Z" fill="#331547"/>
        </g>
      </g>
    </g>`;
  function play(root) {
    root.querySelector(".wi-pencil").animate(positions,{duration:5200,fill:"both"});
  }
  return {art,play};
}

// Keep the scan and magnification in their original local coordinates.
// The graph now extends through both edges instead of ending at a card.
function insights({w, top, band}) {
  const compact = w < 700;
  const scale = Math.min(1.37, band*.54/268,compact?w/525:Infinity);
  const width = w/scale;
  const left = 337-width/2;
  const base = 259 + band*.49/scale;
  const stride = width/9.25;
  const points = [0.26,.36,.19,.28,.52,.39,.66,.8,.67,.85,.77].map((height,i)=>({
    x:left+(i-.375)*stride, y:base-height*band/scale,
  }));
  const line = 'M'+points.map(({x,y})=>x+','+y).join('L');
  const art = `
    <defs>
      <linearGradient id="wi-glass-tint" x2="1" y2="1">
        <stop stop-color="#fff" stop-opacity=".48"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#9f88fd" stop-opacity=".32"/>
      </linearGradient>
      <g id="wi-chart">
        ${[.1,.3,.5,.7].map(p=>`<path class="wi-rule" d="M${left-100} ${base-p*band/scale}h${width+200}" stroke-width="1.5" stroke-dasharray="6 7" opacity=".65"/>`).join('')}
        ${points.map(({x,y},i)=>`<g class="wi-bar" style="--delay:${i*.095}s">
          <rect x="${x-.31*stride}" y="${y+42}" width="${.62*stride}" height="${base-y-42}" rx="14"
            fill="${i===7?'#dcfa69':'var(--wi-lilac)'}"/>
          <rect x="${x-.31*stride}" y="${y+42}" width="${.62*stride}" height="${base-y-42}" rx="14"
            fill="url(#wi-hatch)" opacity=".34"/>
        </g>`).join('')}
        <path class="wi-line" d="${line}" pathLength="1" stroke="var(--wi-violet)" stroke-width="6" fill="none" stroke-linejoin="round"/>
        ${points.map(({x,y},i)=>`<circle class="wi-point" cx="${x}" cy="${y}" r="10" stroke="var(--wi-violet)" stroke-width="5" fill="var(--wi-paper)" style="--delay:${.3+i*.2}s"/>`).join('')}
      </g>
      <clipPath id="wi-glass"><circle cx="337" cy="259" r="103"/></clipPath>
    </defs>
    <g transform="translate(${w*(compact?.45:.5)} ${top+band*.43}) scale(${scale}) translate(-337 -259)">
      <use href="#wi-chart"/>
      <g class="wi-lens">
        <path d="M417 339l139 139" stroke="#45205d" stroke-width="40" stroke-linecap="round"/>
        <path d="M424 344l127 128" stroke="#894bb1" stroke-width="22" stroke-linecap="round"/>
        <path d="M437 359l16 16" stroke="#d9fa59" stroke-width="41"/>
        <g clip-path="url(#wi-glass)">
          <circle cx="337" cy="259" r="104" fill="var(--intro-bg)"/>
          <g transform="translate(337 259) scale(1.43) translate(-337 -259)">
            <g class="wi-counter"><use href="#wi-chart"/></g>
          </g>
          <circle cx="337" cy="259" r="105" fill="url(#wi-glass-tint)"/>
          <path d="M257 226A87 87 0 0 1 314 175" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="9"/>
        </g>
        <circle cx="337" cy="259" r="110" fill="none" stroke="var(--wi-deep)" stroke-width="18"/>
        <circle cx="337" cy="259" r="102" fill="none" stroke="#c391e4" stroke-width="4"/>
      </g>
    </g>`;
  return {art};
}

const scenes = [journey, calendar, insights];
// A single full-viewport SVG, not an aspect-ratio-contained image. The art
// strip is measured from the real copy/actions and may deliberately bleed to
// the edge. For short landscape it takes the free side, never the controls.
export function wideScene(root, index, width, height, start, end, reduce,
  artLeft = 0, artWidth = width, compact = false) {
  const scale = Math.min(artWidth/(compact?480:990),(end-start)/(compact?320:354));
  if (!Number.isFinite(scale) || scale <= 0) return;
  const viewW = width/scale, viewH = height/scale;
  const w = artWidth/scale;
  const top = start/scale, band = (end-start)/scale;
  const left = artLeft/scale;
  const {art,play} = scenes[index]({w,top,band});
  root.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} ${viewH}" aria-hidden="true">
    <defs>${definitions}
      <clipPath id="wi-safe-art" clipPathUnits="userSpaceOnUse"><rect x="${left}" y="${top}" width="${w}" height="${band}"/></clipPath>
      <linearGradient id="wi-ambient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--wi-mist)" stop-opacity=".44"/><stop offset=".48" stop-color="var(--intro-bg)" stop-opacity="0"/><stop offset="1" stop-color="var(--wi-mist)" stop-opacity=".23"/></linearGradient>
    </defs>
    <rect width="${viewW}" height="${viewH}" fill="url(#wi-ambient)"/>
    <g clip-path="url(#wi-safe-art)"><g transform="translate(${left} 0)">${art}</g></g>
  </svg>`;
  if (!reduce && play && root.animate) play(root);
}

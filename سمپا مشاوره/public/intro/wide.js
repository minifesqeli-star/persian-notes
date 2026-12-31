// Artwork for tablet and desktop. The viewBox stays fixed when the window resizes.
// Only the current slide is mounted, so SVG paint servers have unique IDs.
const paints = {
  grape: ["#ae68dc", "#7431a6", "#451867"],
  violet: ["#8043b8", "#512078", "#321448"],
  lilac: ["#f3dbff", "#cf9bef", "#9553bf"],
  paper: ["#fff", "#fcf6ff", "#ebd9f6"],
  pages: ["#e3cfeb", "#fff", "#e7d4ee"],
  lime: ["#f4ffae", "#d9fa59", "#b3db22"],
  honey: ["#fff1a7", "#ffc24b", "#dd7b1d"],
};
const definitions = Object.entries(paints).map(([id, colors]) =>
  `<linearGradient id="wi-${id}" x2="0.35" y2="1">
    ${colors.map((c, i) => `<stop offset="${i/2}" stop-color="${c}"/>`).join("")}
  </linearGradient>`
).join("");

function spark(x, y, scale, color) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path class="wi-spark" d="M0 -21 Q3 -3 19 0 Q3 3 0 21 Q-3 3 -19 0 Q-3 -3 0 -21" fill="${color}"/>
  </g>`;
}

function book(x, y, width, angle, shade, spine, ribbon) {
  const edge = width - 18;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <rect x="3" y="12" width="${width}" height="67" rx="14" fill="#260834" opacity=".14"/>
    <rect width="${width}" height="68" rx="13" fill="${spine}"/>
    <rect width="${width}" height="62" rx="12" fill="url(#wi-${shade})"/>
    <path d="M${edge} 9H55 Q39 9 39 33T55 57H${edge} Q${edge-8} 33 ${edge} 9" fill="url(#wi-pages)"/>
    <path d="M53 22h${edge-65} M54 37h${edge-62} M57 46h${edge-67}" stroke="#cdb2db" stroke-width="2" opacity=".55"/>
    <path d="M9 10Q12 4 25 6H${edge}" stroke="#fff" opacity=".32" stroke-width="3" fill="none"/>
    <path d="M16 19v29m9-29v29" stroke="#fff" stroke-width="3" opacity=".55"/>
    <path d="M${edge-87} 25h30v66l-15-12-15 12z" fill="url(#wi-${ribbon})"/>
    <path d="M${edge-87} 25h30v6h-30z" fill="#371546" opacity=".16"/>
  </g>`;
}

function journey() {
  return `
    <path class="wi-trail" d="M60 338C-8 197 246 204 232 124S69 98 133 145S449 22 588 133Q661 195 598 256" />
    <g class="wi-stack">
      ${book(122,390,392,-2,"violet","#310d48","honey")}
      ${book(182,329,369,1,"lilac","#a75aca","violet")}
      ${book(129,266,342,-3,"grape","#521b74","lime")}
    </g>
    <g class="wi-cap">
      <g transform="rotate(-9 332 163)">
        <path d="M196 151v81q125-56 250 0v-81" fill="url(#wi-violet)"/>
        <path d="M196 153l125 64 125-64v22l-125 63-125-63" fill="#2c093f" opacity=".45"/>
        <path d="M196 232q125-56 250 0" fill="none" stroke="#3b1250" stroke-width="10"/>
        <path d="M110 128v13l211 94 211-94v-13" fill="#3c1158"/>
        <path d="M110 128 321 36 532 128 321 221Z" fill="url(#wi-grape)" stroke="#ae6fd3" stroke-width="3"/>
        <path d="M124 128 321 42 518 128" fill="none" stroke="#e9baff" stroke-width="3" opacity=".6"/>
        <path d="M321 128 474 160V207" fill="none" stroke="#f6ff97" stroke-width="7"/>
        <ellipse cx="321" cy="127" rx="15" ry="8" fill="url(#wi-lime)"/>
        <g class="wi-tassel">
          <path d="M474 205v31" stroke="#d8fb59" stroke-width="7"/>
          <path d="M474 228q-22 8-20 61q21 9 40 0-1-52-20-61" fill="url(#wi-lime)"/>
          <path d="M474 234v55m-6-52-5 51m17-50 6 50" stroke="#aac729" stroke-width="2"/>
          <circle cx="474" cy="227" r="11" fill="url(#wi-honey)"/>
        </g>
      </g>
    </g>
    ${spark(89,234,1.15,"#b789ec")}${spark(558,295,1.3,"#b3d533")}`;
}

function calendar() {
  const checks = [4,3,7,11,10];
  const dates = Array.from({length:15}, (_,i)=>{
    const step = checks.indexOf(i);
    return `<g transform="translate(${172+i%5*61} ${200+Math.floor(i/5)*64})">
      <rect width="49" height="48" rx="11" fill="#ecdff6"/>
      ${step<0?"":`<g class="wi-date" style="--delay:${.35+step*.48}s">
        <rect width="49" height="48" rx="11" fill="url(#wi-lime)"/>
        <path class="wi-tick" d="M13 24l8 9 16-18" fill="none" stroke="#402152" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>
      </g>`}
    </g>`;
  }).join("");
  return `
    <path class="wi-trail" d="M87 204C11 361 226 474 418 401S688 135 536 101Q487 89 499 128T602 152"/>
    <g transform="rotate(-7 337 265)">
      <path d="M435 109Q488 92 498 138L561 428 453 438Z" fill="url(#wi-violet)"/>
      <path d="M166 424H555V439H166Z" fill="#5b2774"/>
      <rect x="141" y="103" width="365" height="337" rx="32" fill="#9662b8"/>
      <rect x="131" y="91" width="365" height="338" rx="30" fill="url(#wi-paper)" stroke="#dec4f0" stroke-width="3"/>
      <path d="M131 171V121Q131 91 161 91H466Q496 91 496 121V171Z" fill="url(#wi-grape)"/>
      ${[187,270,353,436].map(x=>`<circle cx="${x}" cy="126" r="13" fill="#421664"/>
        <rect x="${x-8}" y="64" width="16" height="68" rx="8" fill="url(#wi-honey)"/>`).join("")}
      ${dates}
      <path d="M175 400H365" stroke-width="6" stroke="#d5b6ec" stroke-linecap="round"/>
    </g>
    <g transform="translate(504 373)">
      <circle r="88" cy="7" fill="#46245f"/><circle r="88" fill="url(#wi-lilac)"/>
      <circle r="74" fill="url(#wi-paper)" stroke="#8752ad" stroke-width="3"/>
      ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="M0-57v5" stroke="#966daf" stroke-linecap="round" stroke-width="5"/>`).join("")}
      <path d="M0 0l-29-18" stroke="#402053" stroke-linecap="round" stroke-width="9"/>
      <path class="wi-hand" d="M0 0v-42" stroke="#8947b1" stroke-linecap="round" stroke-width="7"/>
      <circle r="9" fill="#582875"/>
    </g>
    ${spark(86,277,1.1,"#b8d533")}${spark(571,207,1.4,"#ba87e1")}`;
}

function insights() {
  const line = "M148 320L236 233 324 274 412 172 500 123";
  return `
    <defs>
      <g id="wi-chart">
        <rect x="84" y="73" width="485" height="353" rx="33" fill="url(#wi-paper)"/>
        <g stroke="#d3b6e3" stroke-width="2" stroke-dasharray="5 8">
          <path d="M117 154h418M117 227h418M117 300h418"/>
        </g>
        ${[45,120,86,170,219].map((h,i)=>`<rect class="wi-bar" x="${121+88*i}" y="${391-h}" width="54" height="${h}" rx="11"
          style="--delay:${i*.12}s" fill="url(#wi-${i===4?"lime":"lilac"})"/>`).join("")}
        <path class="wi-line" d="${line}" stroke="#77329e" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        ${[[148,320],[236,233],[324,274],[412,172],[500,123]].map(([x,y],i)=>`
          <circle class="wi-point" cx="${x}" cy="${y}" r="10" stroke="#77329e" stroke-width="5" fill="#fff" style="--delay:${.4+i*.34}s"/>`).join("")}
      </g>
      <clipPath id="wi-glass"><circle cx="337" cy="259" r="103"/></clipPath>
    </defs>
    <g transform="rotate(-5 337 259)">
      <rect x="93" y="86" width="485" height="353" rx="33" fill="url(#wi-grape)"/>
      <use href="#wi-chart"/>
      <g class="wi-lens">
        <path d="M417 339l139 139" stroke="#45205d" stroke-width="40" stroke-linecap="round"/>
        <path d="M424 344l127 128" stroke="#894bb1" stroke-width="22" stroke-linecap="round"/>
        <path d="M437 359l16 16" stroke="#d9fa59" stroke-width="41"/>
        <g clip-path="url(#wi-glass)">
          <g transform="translate(337 259) scale(1.43) translate(-337 -259)">
            <g class="wi-counter"><use href="#wi-chart"/></g>
          </g>
          <circle cx="337" cy="259" r="105" fill="url(#wi-glass-tint)"/>
          <path d="M257 226A87 87 0 0 1 314 175" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="9"/>
        </g>
        <circle cx="337" cy="259" r="110" fill="none" stroke="url(#wi-violet)" stroke-width="18"/>
        <circle cx="337" cy="259" r="102" fill="none" stroke="#c391e4" stroke-width="4"/>
      </g>
    </g>
    ${spark(598,161,1.1,"#a478d0")}${spark(70,357,1.2,"#b0d128")}`;
}

const scenes = [journey, calendar, insights];
export function wideScene(index) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="520" viewBox="0 0 680 520" aria-hidden="true">
    <defs>${definitions}
      <radialGradient id="wi-shadow"><stop stop-color="#321347" stop-opacity=".28"/><stop offset="1" stop-color="#321347" stop-opacity="0"/></radialGradient>
      <linearGradient id="wi-glass-tint" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#9f88fd" stop-opacity=".32"/></linearGradient>
    </defs>
    <ellipse cx="329" cy="463" rx="285" ry="30" fill="url(#wi-shadow)"/>
    ${scenes[index]()}
    ${spark(115,89,.75,"#ffc45d")}${spark(552,56,.65,"#ad83de")}
  </svg>`;
}

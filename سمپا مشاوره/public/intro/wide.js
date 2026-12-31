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

function journey() {
  // Steps share a single projection. Each landing rises by 71, with an
  // 18-unit fall along the front edge and a 68 × 64 depth vector.
  const steps = [3,2,1,0].map(i=>{
    const height=68+71*i;
    return `<g transform="translate(${175+100*i} ${340-53*i})">
      <path d="M0 0l-68-64v${height}l68 64Z" fill="url(#wi-violet)"/>
      <path d="M0 0l100 18v${height}L0 ${height}Z" fill="url(#wi-facet)"/>
      <path d="M0 0l-68-64 100 18 68 64Z" fill="url(#wi-tread)" stroke="#eedfff" stroke-linejoin="round" stroke-width="2"/>
      <path d="M0 0v${height}m0-14 100 18" fill="none" stroke="#f6dbff" opacity=".23" stroke-width="2"/>
      <path d="M0 6l100 18" stroke="#e5b4ff" stroke-width="3" opacity=".58"/>
      <g transform="translate(16 -23) skewY(10)">
        <ellipse rx="39" ry="12" fill="#723997" opacity=".25"/>
        <ellipse rx="35" ry="10" fill="none" stroke="#fff" stroke-opacity=".76" stroke-width="2"/>
        <g class="wi-pad" style="--arrival:${[0,1.3,2.4,3.5][i]}s">
          <ellipse rx="36" ry="10" fill="#e1ff72"/>
          <ellipse class="wi-ripple" rx="36" ry="10" fill="none" stroke="#eeffb0" stroke-width="3"/>
          <path d="M21 57l10 10 16-20" fill="none" stroke="#edff99" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
    </g>`;
  }).join("");
  return `
    <defs>
      <linearGradient id="wi-facet" x2=".28" y2="1">
        <stop stop-color="#bf85ed"/><stop offset=".48" stop-color="#8742bf"/><stop offset="1" stop-color="#47206a"/>
      </linearGradient>
      <linearGradient id="wi-tread" x2=".2" y2="1">
        <stop stop-color="white"/><stop offset="1" stop-color="#d0a6f5"/>
      </linearGradient>
      <radialGradient id="wi-pearl" cx=".35" cy=".22" r=".78">
        <stop stop-color="#ffffef"/><stop offset=".34" stop-color="#eeff83"/>
        <stop offset=".72" stop-color="#d0f737"/><stop offset=".94" stop-color="#93b619"/><stop offset="1" stop-color="#dcfc56"/>
      </radialGradient>
      <radialGradient id="wi-aura"><stop stop-color="#eaff71" stop-opacity=".6"/><stop offset="1" stop-color="#edff91" stop-opacity="0"/></radialGradient>
    </defs>
    <path class="wi-trail" d="M75 240C65 123 264 201 262 100C260 38 183 94 247 103S365 23 433 62"/>
    <path d="M98 354L168 432 601 494 494 403Z" fill="url(#wi-shadow)"/>
    ${steps}
    <g transform="translate(491 158)">
      <g class="wi-burst">
        ${Array.from({length:9},(_,i)=>`<path transform="rotate(${(i-4)*23})" d="M0-51v-17" stroke="${i%2?"#b387ec":"#e7bd37"}" stroke-width="6" stroke-linecap="round"/>`).join("")}
      </g>
      <g class="wi-hop"><g class="wi-orb">
        <circle cy="-34" r="77" fill="url(#wi-aura)"/>
        <circle cy="-34" r="34" fill="url(#wi-pearl)" stroke="#e5fc8d" stroke-width="1.5"/>
        <path d="M-23-46Q-18-57-7-58" fill="none" stroke="white" stroke-width="5" stroke-linecap="round" opacity=".85"/>
        <path class="wi-win" d="M-14-33l10 10 19-22" fill="none" stroke="#552073" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      </g></g>
    </g>
    ${spark(116,187,1.1,"#b789ec")}${spark(599,272,1.3,"#b3d533")}`;
}

function calendar() {
  const checks = [4,3,7,6,10,11,12];
  const dates = Array.from({length:15}, (_,i)=>{
    const step = checks.indexOf(i);
    return `<g transform="translate(${151+i%5*59} ${202+Math.floor(i/5)*64})">
      <rect width="49" height="48" rx="11" fill="#e5d5ef"/>
      <rect width="49" height="45" rx="11" fill="#efe4f8"/>
      ${step<0?"":`<g class="wi-date" style="--delay:${.45+step*.59}s">
        <rect width="49" height="48" rx="11" fill="url(#wi-lime)"/>
        <path class="wi-tick" d="M13 24l8 9 16-18" fill="none" stroke="#402152" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>
      </g>`}
    </g>`;
  }).join("");
  return `
    <path class="wi-trail" d="M94 209C-2 277 105 424 190 363M524 104Q655 125 574 245"/>
    <path d="M428 111Q493 81 505 143L578 426Q581 444 564 444H400Z" fill="url(#wi-violet)"/>
    <g transform="translate(-8 0)">
    <rect x="114" y="106" width="383" height="342" rx="31" fill="#522373"/>
    ${[2,1,0].map(i=>`<rect x="114" y="${98+i*8}" width="378" height="325" rx="29" fill="url(#wi-paper)" stroke="#cea7e3" stroke-width="2"/>`).join("")}
    <path d="M114 171V125Q114 94 145 94H461Q492 94 492 125V171Z" fill="url(#wi-grape)"/>
    ${[174,260,346,432].map(x=>`<g transform="translate(${x} 131)">
      <circle r="14" fill="#37174c" stroke="#bc80dd" stroke-width="3"/>
      <path d="M19-37C19-83 0-80 0-46V-3" stroke="#804324" stroke-width="17" stroke-linecap="butt" fill="none"/>
      <path d="M19-37C19-83 0-80 0-46V-5" stroke="url(#wi-honey)" stroke-width="14" stroke-linecap="butt" fill="none"/>
      <path d="M9-65Q-2-65-2-41V-12" stroke="#fff7bc" stroke-width="3" stroke-linecap="round" fill="none"/>
    </g>`).join("")}
    ${dates}
    </g>
    <g transform="translate(534 367)">
      <circle r="100" cx="-5" cy="5" opacity=".14" fill="#361a4d"/>
      <circle r="96" cy="6" fill="#46245f"/><circle r="96" fill="url(#wi-lilac)"/>
      <circle r="81" fill="url(#wi-paper)" stroke="#8752ad" stroke-width="4"/>
      ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="M0-68v${i%3?5:10}" stroke="#8655ac" stroke-linecap="round" stroke-width="${i%3?4:6}"/>`).join("")}
      <path class="wi-hour" d="M0 0v-38" stroke="#402053" stroke-linecap="round" stroke-width="10"/>
      <path class="wi-hand" d="M0 7v-51" stroke="#8947b1" stroke-linecap="round" stroke-width="7"/>
      <circle r="9" fill="#582875"/><circle r="4" fill="#fadb76"/>
    </g>
    ${spark(79,324,1,"#b8d533")}${spark(573,174,1.3,"#ba87e1")}`;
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

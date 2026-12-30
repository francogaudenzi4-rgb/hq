import { html, useMemo } from './ui.js';
import { phaseOf } from './logic.js';
const SKY = { dawn: ['#274b86', '#7aa6dc', '#ffd9a0'], day: ['#1d63b5', '#58a6ea', '#bfe2ff'], dusk: ['#1c2a63', '#5c5fae', '#ffb27a'], night: ['#070f22', '#0f2145', '#1f3d74'] };
const LAND = { dawn: ['#5f83b8', '#3a5b90', '#1b3460'], day: ['#7fb0e0', '#3f77b5', '#1c4a80'], dusk: ['#5a5590', '#39376d', '#1c2350'], night: ['#1b3158', '#132546', '#0f1e3a'] };
// Trail from the valley to the summit; one lamp per habit due today.
const TRAIL = [[24, 318], [96, 300], [70, 282], [156, 270], [128, 252], [212, 240], [190, 224], [262, 212], [300, 190]];
const seg = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1])); const LEN = seg.reduce((a, b) => a + b, 0);
const at = t => { let d = t * LEN; for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const f = d / seg[i]; return [TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * f, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * f]; } d -= seg[i]; } return TRAIL[TRAIL.length - 1]; };
const STARS = Array.from({ length: 46 }, (_, i) => [(i * 83) % 390, (i * 47) % 180, .5 + (i * 7 % 10) / 10]);

export function Scene({ hour, done, total, title, sub, side, children }) {
  const phase = phaseOf(hour), sky = SKY[phase], land = LAND[phase], pct = total ? Math.round(done / total * 100) : 0, night = phase === 'night';
  const lamps = useMemo(() => Array.from({ length: total }, (_, i) => at(total === 1 ? 1 : (i + 1) / total)), [total]); const C = 2 * Math.PI * 50;
  return html`<header class=${'scene ' + phase}><svg viewBox="0 40 390 290" preserveAspectRatio=${matchMedia('(min-width:900px)').matches ? 'xMidYMax meet' : 'xMidYMax slice'} role="img" aria-label=${`${done} of ${total} done today, ${pct} percent`}>
    <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color=${sky[0]}/><stop offset=".55" stop-color=${sky[1]}/><stop offset="1" stop-color=${sky[2]}/></linearGradient><radialGradient id="lamp"><stop stop-color="#ffd76a" stop-opacity=".75"/><stop offset="1" stop-color="#ffc20e" stop-opacity="0"/></radialGradient>
      <linearGradient id="near" x2="0" y2="1"><stop stop-color=${land[2]}/><stop offset="1" stop-color="#05070f"/></linearGradient></defs>
    <rect x="-900" width="2200" height="340" fill="url(#sky)"/>
    ${night && STARS.map(([x, y, r]) => html`<circle cx=${x} cy=${y} r=${r} fill="#dcecff" opacity=${.35 + r / 3}/>`)}
    <path fill=${land[0]} d="M-900 250 L-760 200 L-600 246 L-400 250 L-300 190 L-210 236 L-120 176 L-20 232 L40 186 L92 220 L150 168 L214 214 L270 160 L340 206 L420 158 L520 220 L620 170 L790 240 L960 190 L1300 240 V340 H-900Z"/>
    <path fill=${land[1]} d="M-900 280 L-700 236 L-400 290 L-260 226 L-150 268 L-40 222 L50 262 L120 226 L200 252 L262 204 L330 246 L410 210 L540 262 L680 214 L790 270 L1000 226 L1300 280 V340 H-900Z"/>
    <path fill="url(#near)" d="M-900 338 L-400 332 L-120 326 L0 306 L70 268 L128 240 L190 212 L248 200 L300 178 L336 206 L372 214 L430 246 L560 286 L790 316 L1300 336 V341 H-900Z"/>
    <polyline points=${TRAIL.map(p => p.join()).join(' ')} fill="none" stroke="#dcecff" stroke-opacity=".28" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>
    ${lamps.map(([x, y], i) => i < done ? html`<g key=${i} class="lit"><circle cx=${x} cy=${y} r="15" fill="url(#lamp)"/><circle cx=${x} cy=${y} r="4" fill="#ffd451"/></g>` : html`<circle key=${i} cx=${x} cy=${y} r="3" fill="#dcecff" fill-opacity=".45"/>`)}
    <path d="M300 179 V170" stroke="#eef5ff" stroke-width="2" stroke-linecap="round"/><path class=${pct === 100 ? 'flag up' : 'flag'} d="M301 168 L316 173 L301 178Z" fill=${pct === 100 ? '#ffc20e' : '#dcecff'} fill-opacity=${pct === 100 ? 1 : .55}/>
    <g transform="translate(296 126) scale(.8)"><circle r="42" fill=${night ? '#dcecff' : '#ffd451'}/>${night && html`<g fill="#b9d3f2"><circle cx="-20" cy="-18" r="7"/><circle cx="24" cy="20" r="5"/><circle cx="20" cy="-24" r="4"/><circle cx="-22" cy="22" r="5"/></g>`}
      <circle r="50" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="6"/><circle class="ring" r="50" fill="none" stroke=${night ? '#7fc4ff' : '#fff4cf'} stroke-width="6" stroke-linecap="round" stroke-dasharray=${`${pct / 100 * C} ${C}`} transform="rotate(-90)" opacity=${pct ? 1 : 0}/>
      <text text-anchor="middle" y="11" class="pct">${pct}<tspan class="pc" dy="-9">%</tspan></text></g></svg>
    <div class="scene-t"><h1>${title}</h1><p>${sub}</p>${children}</div>${side && html`<div class="scene-b">${side}</div>`}</header>`;
}

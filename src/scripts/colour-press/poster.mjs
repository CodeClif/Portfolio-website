import { kiosk } from './kiosk.mjs';
import { storefront } from './storefront.mjs';
import { courtyard } from './courtyard.mjs';

export const inks = {
  red:   { name:'Red',   hex:'#c52628', base:'#c52628', deep:'#32191d', paper:'#ffd2ab', warm:'#faaf3b', cool:'#963133', accent:'#246644', shade:'#7a2825', light:'#ffe8b8', ink:'#231613' },
  gold:  { name:'Gold',  hex:'#faaf3b', base:'#faaf3b', deep:'#123d32', paper:'#ffecc7', warm:'#c52628', cool:'#246644', accent:'#c52628', shade:'#753735', light:'#ffdfa0', ink:'#16271e' },
  green: { name:'Green', hex:'#246644', base:'#246644', deep:'#0b2926', paper:'#ffe9ad', warm:'#c52628', cool:'#407957', accent:'#faaf3b', shade:'#184133', light:'#fff0b6', ink:'#10241c' },
};
export const scenes = [
  { title:'The Corner', slug:'the-corner', caption:'A corner kiosk with a corrugated shutter and cables crossing the evening sky.', render:kiosk },
  { title:'Painted Front', slug:'painted-front', caption:'A hand-painted storefront with a striped canopy and a sharply angled shadow.', render:storefront },
  { title:'Louvre Light', slug:'louvre-light', caption:'A courtyard of louvred windows, warm light and repeating shadows.', render:courtyard },
];
export const posterSize = { width:640, height:820 };
export const rotateScene = (index, delta) => ((index + delta) % scenes.length + scenes.length) % scenes.length;

export function renderPoster(index, ink, {preview=false}={}) {
  const s = scenes[index], c = { ...inks[ink], mood:ink };
  const number = String(index + 1).padStart(2,'0');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${preview ? 760 : 820}" viewBox="0 0 640 ${preview ? 760 : 820}" role="img" aria-labelledby="cp-work-title cp-work-desc">
  <title id="cp-work-title">${s.title}, ${c.name} edition</title>
  <desc id="cp-work-desc">${s.caption}</desc>
  <defs>
    <clipPath id="cp-art-clip"><path d="M0 0h640v760H0z"/></clipPath>
    <pattern id="cp-grain" width="23" height="19" patternUnits="userSpaceOnUse"><path d="M1 2h1m5 7h2m10 4h1m-4 5h1M9 2h1m5 4h1m6 8h1M3 13h1" stroke="#f7eacb" stroke-width=".8"/></pattern>
  </defs>
  <g clip-path="url(#cp-art-clip)">
    ${s.render(c)}
    <path fill="url(#cp-grain)" d="M0 0h640v760H0z" opacity=".24" pointer-events="none"/>
    <path d="M19 38V19h19m564 0h19v19m0 684v19h-19m-564 0H19v-19" fill="none" stroke="${c.paper}" stroke-opacity=".68" stroke-width="1.5"/>
  </g>
  <path fill="#f6eddb" d="M0 760h640v60H0z"/>
  <path d="M0 760h640" stroke="${c.base}" stroke-width="4"/>
  <g fill="#1d261c">
    <text x="23" y="796" font-family="Arial,Helvetica,sans-serif" font-size="25" font-weight="700" letter-spacing="-.35">${s.title}</text>
    <text x="614" y="784" text-anchor="end" font-family="monospace" font-size="10" letter-spacing="1.2">COLOUR PRESS / CLIF CODE</text>
    <text x="614" y="803" text-anchor="end" font-family="monospace" font-size="12" font-weight="700" letter-spacing="1.5">PLATE ${number} · ${c.name.toUpperCase()}</text>
  </g>
</svg>`;
}

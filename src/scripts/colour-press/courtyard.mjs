export function courtyard(c) {
  const sunX = {red:448,gold:380,green:476}[c.mood] ?? 448;
  const grid = Array.from({length:9},(_,i)=>`<path d="M${-360+i*148} 760 392 437"/>`).join('');
  const shutters = Array.from({length:14},(_,i)=>{
    const y=157+i*14;
    return `<path d="m51 ${y} 198 31v8l-198-29Z" fill="${i%4===0?c.warm:c.ink}" opacity="${i%4===0?.83:.83}"/><path d="m51 ${y} 198 31" stroke="${c.paper}" stroke-opacity=".4"/>`;
  }).join('');
  const canes = Array.from({length:8},(_,i)=>{
    const x=425+i*14;
    const tip=x+(i-3)*8, side=i%2?1:-1;
    return `<path d="M${tip} 272Q${x} 298 ${x+3} 360" fill="none" stroke="${c.cool}" stroke-width="4"/><path d="M${tip} 282Q${tip+side*18} 255 ${tip+side*32} 250Q${tip+side*27} 269 ${tip} 282Z" fill="${i%2?c.deep:c.cool}"/>`;
  }).join('');
  return `
  <defs>
    <pattern id="ct-dot" patternUnits="userSpaceOnUse" width="7" height="7"><circle cx="1" cy="2" r=".8" fill="${c.ink}"/></pattern>
    <pattern id="ct-grit" patternUnits="userSpaceOnUse" width="19" height="17"><path d="M2 4h1m11 2h2M4 13h2m11 1h1" stroke="${c.paper}" stroke-width=".8"/></pattern>
    <clipPath id="ct-left"><path d="M0 92 283 172v325L0 628Z"/></clipPath>
    <clipPath id="ct-window"><path d="m51 148 198 45v183L51 376Z"/></clipPath>
    <clipPath id="ct-ground"><path d="M0 563 289 444h168l183 51v265H0Z"/></clipPath>
  </defs>
  <path fill="${c.base}" d="M0 0h640v760H0z"/>
  <circle cx="${sunX}" cy="145" r="101" fill="${c.accent}"/>
  <circle cx="${sunX+6}" cy="151" r="99" fill="none" stroke="${c.paper}" stroke-opacity=".5" stroke-width="2"/>
  <path d="M0 418 233 430 389 401 640 437v323H0Z" fill="${c.shade}"/>
  <path d="M281 273 393 234l247 3v251l-251-47-108 58Z" fill="${c.warm}"/>
  <path d="M389 269 640 274v214l-251-47Z" fill="${c.light}"/>
  <path d="M389 269 640 274v25l-251-12Z" fill="${c.deep}"/>
  <path d="M389 287 640 299v61l-251-15Z" fill="url(#ct-dot)" opacity=".28"/>
  <path d="M262 266 392 221l248 6v16l-249-4-129 48Z" fill="${c.ink}"/>
  <path d="M280 304 387 276v170l-107 49Z" fill="${c.cool}"/>
  <path d="M302 455v-80q0-32 24-43t24 17v92Z" fill="${c.deep}"/>
  <path d="M311 453v-76q0-22 12-33v105Z" fill="${c.ink}" opacity=".67"/>
  <path d="M0 563 289 444h168l183 51v265H0Z" fill="${c.paper}"/>
  <g clip-path="url(#ct-ground)" stroke="${c.shade}" stroke-width="2" opacity=".6">${grid}<path d="M0 491h640M0 531h640M0 581h640M0 647h640M0 735h640"/></g>
  <path d="M309 453 457 441 640 492v65L409 493 61 760H0v-77Z" fill="${c.ink}" opacity=".32"/>
  <path d="M0 92 283 172v325L0 628Z" fill="${c.base}"/>
  <g clip-path="url(#ct-left)"><path d="M0 114 283 187v55L0 169Z" fill="${c.ink}" opacity=".2"/><path fill="url(#ct-grit)" opacity=".42" d="M0 107h288v540H0z"/></g>
  <path d="m31 128 244 54v225L31 407Z" fill="${c.deep}"/>
  <path d="m45 142 207 47v205L45 391Z" fill="${c.cool}"/>
  <path d="m52 149 197 44v183H52Z" fill="${c.shade}"/>
  <g clip-path="url(#ct-window)">${shutters}</g>
  <path d="m133 172 9 2v203h-9zm-94 209 220 3 12 11v7L35 398Z" fill="${c.paper}"/>
  <path d="M0 92 289 165l12 19-301-64Z" fill="${c.ink}"/>
  <path d="M0 97 293 173l-3 5L0 107Z" fill="${c.accent}"/>
  <path d="m284 178 16 7v307l-16 9Z" fill="${c.deep}"/>
  <path d="M0 435 283 424v73L0 628Z" fill="${c.deep}"/>
  <path d="M5 455 281 434v12L0 469Z" fill="${c.cool}"/>
  <path d="M0 542 282 475v22L0 628Z" fill="url(#ct-dot)" opacity=".43"/>
  <path d="M399 358 563 361l19 117-218-27Z" fill="${c.ink}" opacity=".15"/>
  ${canes}
  <path d="m410 352 122 1-16 96-89-3Z" fill="${c.accent}"/>
  <path d="m474 353 58 0-16 96-41-2Z" fill="${c.ink}" opacity=".24"/>
  <ellipse cx="471" cy="352" rx="62" ry="13" fill="${c.warm}"/>
  <ellipse cx="471" cy="351" rx="55" ry="8" fill="${c.deep}"/>
  <path d="m433 398 78 5m-76 4 74 5m-72 4 70 5m-68 4 65 4" stroke="${c.paper}" stroke-width="2" stroke-opacity=".6"/>
  <path d="m0 703 127-81 22 24L0 745Z" fill="url(#ct-dot)" opacity=".5"/>
  <path d="M573 592q-7-36 24-43 15-7 31 4" fill="none" stroke="${c.cool}" stroke-width="6"/>
  <path d="M0 0h640v760H0Z" fill="url(#ct-grit)" opacity=".21"/>
  `;
}

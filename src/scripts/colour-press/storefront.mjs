export function storefront(c) {
  const {base,deep,paper,warm,cool,ink,accent,shade,light,mood}=c;
  const stripes=Array.from({length:13},(_,i)=>{
    const x=55+i*43, b=29+i*46;
    return `<path d="M${x} 285h43l${b+46-x-43} 95v13q-22 23-46 0v-13z" fill="${i%2?accent:paper}"/><path d="M${b} 380h46v13q-22 23-46 0z" fill="${ink}" opacity=".15"/>`;
  }).join('');
  const grille=Array.from({length:14},(_,i)=>`<path d="M131 ${454+i*9}h181" stroke="${ink}" opacity=".34" stroke-width="2"/>`).join('');
  const tiles=Array.from({length:9},(_,i)=>`<path d="M${63+i*55} 631l25-12 25 12-25 12z" fill="${i%2?accent:warm}"/>`).join('');
  const sunX=mood==='red'?135:mood==='green'?516:444;
  return `<defs>
    <pattern id="sf-stipple" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="${ink}"/></pattern>
    <clipPath id="sf-window"><path d="M369 435h139v139H369z"/></clipPath>
    <pattern id="sf-pave" width="85" height="28" patternUnits="userSpaceOnUse"><path d="M0 0h85M0 28h85M26 0 5 28M67 0 46 28" stroke="${ink}" stroke-width="1" opacity=".3"/></pattern>
  </defs>
  <path fill="${base}" d="M0 0h640v760H0z"/>
  <circle cx="${sunX}" cy="166" r="111" fill="${warm}"/><circle cx="${sunX}" cy="166" r="111" fill="url(#sf-stipple)" opacity=".23"/>
  <path d="M0 186c90-25 188-23 263-55S452 60 640 66M0 207c124-16 176-24 278-58S488 86 640 102" stroke="${deep}" stroke-width="3" opacity=".8" fill="none"/>
  <path d="M0 654h640v106H0z" fill="${cool}"/><path d="M0 654h640v106H0z" fill="url(#sf-pave)"/>
  <path d="m96 646 453-19 91 61v72H248z" fill="${ink}" opacity=".35"/>
  <path d="M96 246 173 205h366l40 41v406l-40 27H96z" fill="${ink}"/>
  <path d="M539 216l43 28v410l-43 26z" fill="${deep}"/>
  <path d="M96 242h443v424H96z" fill="${light}"/>
  <path d="M79 252l33-32h406l31 32z" fill="${shade}"/><path d="M72 252h485v14H72z" fill="${paper}"/>
  <path d="M107 263h419v75H107z" fill="${deep}"/>
  <path d="M115 272h403v58H115z" stroke="${warm}" fill="none" stroke-width="2"/>
  <path d="m128 301 20-14 20 14-20 14zm346 0 20-14 20 14-20 14z" fill="${warm}"/>
  <text x="320" y="312" text-anchor="middle" fill="${paper}" font-family="Georgia,serif" font-size="32" letter-spacing="9" font-weight="bold">CORNER SHOP</text>
  <path d="M55 285h559l13 96H29z" fill="${paper}" opacity="0"/>
  <g transform="translate(0 55)">${stripes}</g>
  <path d="M96 459h443v149H96z" fill="${shade}" opacity=".4"/>
  <path d="M119 432h204v173H119z" fill="${deep}"/><path d="M131 445h181v146H131z" fill="${accent}"/>${grille}
  <path d="M124 441v154m194-154v154" stroke="${paper}" opacity=".47" stroke-width="4"/>
  <path d="M352 424h173v180H352z" fill="${deep}"/><path d="M369 435h139v139H369z" fill="${cool}"/>
  <g clip-path="url(#sf-window)"><path d="m367 529 133-96h35v28L371 578z" fill="${paper}" opacity=".45"/><path d="M441 430v148m-82-73h163" stroke="${ink}" stroke-width="7"/></g>
  <path d="M347 577h182v10H347z" fill="${paper}"/>
  <path d="M92 612h455v53H92z" fill="${deep}"/><path d="M62 632h500v19H62z" fill="${paper}"/>${tiles}
  <path d="M58 654h511v12H58zM113 682h427v8H113z" fill="${ink}" opacity=".48"/>
  <path d="M534 597h31l-6 41h-20z" fill="${warm}"/><path d="M549 599q-25-32-12-36 10-3 12 24 8-45 21-35 8 7-16 39 25-24 29-11 2 9-34 19z" fill="${deep}"/>
  <path d="M0 0h640v760H0z" fill="url(#sf-stipple)" opacity=".10"/>
  <path d="M16 28v-12h12m584 0h12v12m0 704v12h-12m-584 0H16v-12" stroke="${paper}" stroke-width="2" fill="none"/>
  `;
}

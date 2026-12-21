export function kiosk(c) {
  const x = c.mood === 'red' ? 477 : c.mood === 'green' ? 273 : 437;
  return `
  <defs>
    <pattern id="ks-shutter" width="7" height="9" patternUnits="userSpaceOnUse">
      <path d="M0 1h7m-7 4h7" stroke="${c.shade}" stroke-opacity=".55" stroke-width="1.5"/>
      <path d="M0 3h7" stroke="${c.light}" stroke-opacity=".21"/>
    </pattern>
    <pattern id="ks-block" width="115" height="42" patternUnits="userSpaceOnUse">
      <path d="M0 1h115M45 1v41" stroke="${c.ink}" stroke-opacity=".11" fill="none"/>
    </pattern>
    <pattern id="ks-pavers" width="52" height="16" patternUnits="userSpaceOnUse">
      <path d="M0 1h52M18 1v15" stroke="${c.light}" stroke-opacity=".19" fill="none"/>
    </pattern>
    <pattern id="ks-screen" width="8" height="8" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.25" fill="${c.ink}" opacity=".32"/>
      <circle cx="6" cy="6" r="1.25" fill="${c.ink}" opacity=".32"/>
    </pattern>
    <linearGradient id="ks-haze" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="${c.deep}"/><stop offset="1" stop-color="${c.cool}"/>
    </linearGradient>
    <linearGradient id="ks-panel">
      <stop stop-color="${c.ink}" stop-opacity=".16"/><stop offset=".43" stop-color="${c.ink}" stop-opacity="0"/>
      <stop offset="1" stop-color="${c.light}" stop-opacity=".24"/>
    </linearGradient>
  </defs>
  <path fill="url(#ks-haze)" d="M0 0h640v760H0z"/>
  <circle cx="${x}" cy="176" r="102" fill="${c.paper}"/>
  <circle cx="${x}" cy="176" r="105" stroke="${c.light}" stroke-width=".85" fill="none"/>
  <path fill="url(#ks-screen)" d="M0 0H640V265H0z" opacity=".45"/>
  <path d="M0 320H51v-46h45v23h24v-50h62v52h80v-76h89v56h90v-84h16v25h55v72h30v-44h44v32h54v480H0z"
    fill="${c.shade}" opacity=".49"/>
  <path d="M18 281v-51m0 9h48m470 42V125m-16 9h54m-47 13h32" stroke="${c.ink}" stroke-width="4"/>
  <path d="M0 89q246 132 541 45l99-27M0 103q267 131 541 42l99-31M0 115q273 120 541 34l99-30"
    fill="none" stroke="${c.ink}" stroke-width="2" opacity=".73"/>
  <path d="M0 523 640 470v290H0z" fill="${c.deep}"/>
  <path d="M0 627 640 541v47L0 691z" fill="${c.paper}"/>
  <path d="M0 661 640 553v15L0 679z" fill="${c.shade}" opacity=".65"/>
  <path d="M0 701 640 595v165H0z" fill="${c.cool}"/>
  <path d="M0 731 640 616m-390 144 390-102m-7-31-276 133m184-114-203 114m87-96L190 760m93-71-210 71" stroke="${c.ink}" stroke-opacity=".38" stroke-width="2"/>
  <path d="m5 700 370-79 251 20-178 74-322 45H0z" fill="${c.ink}" opacity=".34"/>
  <path d="m66 328 379-31 92 55v240l-92 56-379 55z" fill="${c.ink}" opacity=".38"/>
  <path d="m74 319 370-30v350L74 689z" fill="${c.base}"/>
  <path d="m444 289 85 47v245l-85 58z" fill="${c.accent}"/>
  <path d="m444 289 85 47v245l-85 58z" fill="url(#ks-panel)"/>
  <path d="m74 319 370-30v350L74 689z" fill="url(#ks-block)"/>
  <path d="m73 319 379-34 82 48-6 21-84-44-372 38z" fill="${c.light}"/>
  <path d="m56 309 396-38 88 50-15 21-78-43-386 45z" fill="${c.warm}"/>
  <path d="m56 309 396-38 88 50-15 21-78-43-386 45z" stroke="${c.ink}" stroke-width="2" fill="none"/>
  <path d="M74 674l371-54 85-56v18l-85 58-371 51z" fill="${c.shade}"/>
  <path d="m93 354 326-32v47l-326 37z" fill="${c.paper}"/>
  <g transform="matrix(1 -.104 0 1 111 394)" fill="${c.ink}">
    <text font-family="Georgia,serif" font-size="32" font-weight="700" letter-spacing="1.4">THE CORNER</text>
    <path d="M222-3h68m-60-11h60" stroke="${c.ink}" stroke-width="3"/>
  </g>
  <path d="m104 420 301-36v220l-301 40z" fill="${c.ink}"/>
  <path d="m113 429 144-18v203l-144 20zm151-20 132-16v200l-132 19z" fill="${c.warm}"/>
  <path d="m113 429 144-18v203l-144 20zm151-20 132-16v200l-132 19z" fill="url(#ks-shutter)"/>
  <path d="m117 437 134-18v187l-134 19zm152-21 120-15v185l-120 17z" fill="none" stroke="${c.shade}" stroke-width="2.5"/>
  <path d="M230 535v29m42-36v29" stroke="${c.paper}" stroke-width="4" stroke-linecap="round"/>
  <path d="m461 412 53 22v85l-53-6z" fill="${c.ink}"/><path d="m467 421 39 17v69l-39-6z" fill="${c.deep}"/>
  <path d="m466 448 42 12m-42 8 42 8m-22-48v77" stroke="${c.light}" opacity=".55"/>
  <path d="m58 678 387-59v23L58 703z" fill="url(#ks-pavers)"/>
  <path d="m13 663 25-17 1-13 27 3 10 20-21 8z" fill="${c.ink}" opacity=".28"/>
  <path d="m23 645 11 49 27-5 7-53z" fill="${c.paper}"/><path d="m22 642 47-6v9l-46 7z" fill="${c.warm}"/>
  <path d="M45 643q-27-18-13-37 9 13 10 28m4 8q7-31 27-32-8 18-25 31m-1-2q-10-30 2-46 11 26-2 46" stroke="${c.base}" stroke-width="4" stroke-linecap="round" fill="none"/>
  <path d="M548 137v322h-3V137z" fill="${c.ink}"/>
  <path d="M547 322h38" stroke="${c.ink}" stroke-width="4"/>
  <path d="M577 320h15l6 9h-24z" fill="${c.paper}"/>
  <path d="M548 440q41 20 83 4" stroke="${c.ink}" stroke-opacity=".5" fill="none"/>
  `;
}

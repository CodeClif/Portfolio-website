// The map in the places panel. Tap a place you have already found to jump back to it.
import { places } from '../../data/drive-places.js';

export function createMap(svg, found, go) {
  const make = (tag, attrs, parent = svg) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  };
  make('rect', { x: -71, y: -71, width: 142, height: 142, rx: 10, class: 'land' });
  for (const at of [-40, 0, 40]) make('path', { d: `M${at} -44V44M-44 ${at}H44`, class: 'road' });
  const pins = places.map((p) => {
    const pin = make('g', { class: 'pin' });
    make('circle', { cx: p.ring[0], cy: p.ring[1], r: 9, class: 'tap' }, pin);
    make('circle', { cx: p.ring[0], cy: p.ring[1], r: 3.6, class: 'dot' }, pin);
    make('text', { x: p.ring[0], y: p.ring[1] + 9.5 }, pin).textContent = p.name;
    const jump = () => { if (found.has(p.id)) go(p); };
    pin.addEventListener('click', jump);
    pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') jump(); });
    return { pin, p };
  });
  const me = make('path', { d: 'M0 5.5L-3.8 -4L0 -2L3.8 -4Z', class: 'me' });

  return (car) => {
    for (const { pin, p } of pins) {
      const done = found.has(p.id);
      pin.classList.toggle('found', done);
      if (done) { pin.setAttribute('tabindex', '0'); pin.setAttribute('role', 'button'); pin.setAttribute('aria-label', `Go to ${p.name}`); }
    }
    me.setAttribute('transform', `translate(${car.x} ${car.z}) rotate(${-car.heading * 180 / Math.PI})`);
  };
}

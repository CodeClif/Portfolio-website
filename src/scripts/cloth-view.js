// The whole cloth, full screen: six strips sewn side by side, woven from the
// bottom up while you watch, then handed over as a picture you can keep.
import { weave, STRIP } from '../lib/kente.js';

const STRIPS = 6, THREAD = 7, ROWS = 224;

export function openCloth(spec, title) {
  const rows = weave(spec);
  const view = document.createElement('div');
  view.className = 'cloth-view';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-label', `Cloth woven from ${title}`);
  const canvas = document.createElement('canvas');
  canvas.width = STRIPS * STRIP * THREAD;
  canvas.height = ROWS * THREAD;
  const caption = document.createElement('p');
  caption.textContent = `Woven from “${title}”`;
  view.append(canvas, caption);
  document.body.append(view);
  const scroll = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  const ctx = canvas.getContext('2d');
  // neighbouring strips start half a cloth apart, so blocks fall like a checkerboard
  const shift = Math.floor(rows.length / 2) + 7;
  const drawRow = (y) => {
    const top = canvas.height - (y + 1) * THREAD;
    for (let s = 0; s < STRIPS; s++) {
      const row = rows[(y + (s % 2) * shift + (s >> 1) * 11) % rows.length];
      row.forEach((colour, x) => {
        const left = (s * STRIP + x) * THREAD;
        ctx.fillStyle = colour;
        ctx.fillRect(left, top, THREAD, THREAD);
        // a little light and shade makes each cell read as thread
        ctx.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.14)';
        ctx.fillRect(left, top, THREAD, 2);
        ctx.fillRect(left, top, 1, THREAD);
      });
      ctx.fillStyle = 'rgba(0,0,0,.45)'; // the seam
      ctx.fillRect(s * STRIP * THREAD, top, 2, THREAD);
    }
  };

  let done = 0, start, frame;
  const length = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 2600;
  const finish = () => {
    const picture = new Image();
    picture.alt = `Cloth woven from ${title}`;
    picture.src = canvas.toDataURL('image/png');
    picture.onload = () => {
      canvas.replaceWith(picture);
      caption.textContent += ' · hold to save';
    };
  };
  const step = (now) => {
    start ??= now;
    const upto = Math.ceil(Math.min(1, Math.max(0, now - start) / length) * ROWS);
    while (done < upto) drawRow(done++);
    if (done < ROWS) frame = requestAnimationFrame(step); else finish();
  };
  frame = requestAnimationFrame(step);

  const close = () => {
    cancelAnimationFrame(frame);
    view.remove();
    document.documentElement.style.overflow = scroll;
    removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  // tap outside the cloth to leave; the cloth itself is for holding
  view.addEventListener('click', (e) => { if (e.target.tagName !== 'IMG') close(); });
}

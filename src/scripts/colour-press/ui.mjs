import { inks, scenes, renderPoster, rotateScene, posterSize } from './poster.mjs';

function loadImage(url) {
  return new Promise((resolve,reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

async function downloadPoster(xml, name) {
  const source = URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
  try {
    const image = await loadImage(source);
    const canvas = document.createElement('canvas');
    canvas.width = posterSize.width * 2;
    canvas.height = posterSize.height * 2;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image export is unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
    if (!png) throw new Error('Image export failed');
    const url = URL.createObjectURL(png);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    // Delay revocation so mobile browsers have time to begin consuming the file.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function setupColourPress(root) {
  if (!root) return;
  const el = suffix => root.querySelector(`#press-${suffix}`);
  const controls = [...root.querySelectorAll('[data-colour]')];
  const art = el('art'), save = el('save');
  let index = 0, ink = 'gold', start, saving = false;
  function paint() {
    el('error').hidden = true;
    el('download-note').textContent = 'PNG · 1280 × 1640';
    root.dataset.interaction = 'true';
    el('poster').innerHTML = renderPoster(index,ink,{preview:true});
    root.dataset.ink = ink;
    el('index').textContent = String(index+1).padStart(2,'0');
    el('name').textContent = scenes[index].title;
    for (const button of controls) button.setAttribute('aria-pressed', String(button.dataset.colour === ink));
    el('message').textContent = `${scenes[index].title}. ${inks[ink].name} edition.`;
  }
  function move(delta) {
    index = rotateScene(index,delta);
    paint();
  }
  for (const button of controls) {
    button.addEventListener('click',() => {
      if (ink !== button.dataset.colour) { ink = button.dataset.colour; paint(); }
    });
  }
  el('prev').addEventListener('click',() => move(-1));
  el('next').addEventListener('click',() => move(1));
  art.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  art.addEventListener('pointerdown',event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    start = { id:event.pointerId,x:event.clientX,y:event.clientY };
  });
  art.addEventListener('pointercancel',() => {start=undefined;});
  art.addEventListener('pointerup',event => {
    if (!start || start.id !== event.pointerId) return;
    const dx=event.clientX-start.x, dy=event.clientY-start.y;
    start=undefined;
    if (Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.35) move(dx<0 ? 1 : -1);
  });
  const savePrompt = el('save-label').innerHTML;
  save.addEventListener('click',async () => {
    if (saving) return;
    saving=true;
    el('error').hidden=true;
    save.setAttribute('aria-busy','true');
    save.setAttribute('aria-disabled','true');
    el('save-label').textContent='Saving…';
    try {
      await downloadPoster(renderPoster(index,ink),`clifcode-${scenes[index].slug}-${ink}.png`);
      el('download-note').textContent='PNG download started';
      el('message').textContent='Poster download started.';
    } catch {
      el('error').hidden=false;
      el('message').textContent=el('error').textContent;
    } finally {
      saving=false;
      save.removeAttribute('aria-busy');
      save.removeAttribute('aria-disabled');
      el('save-label').innerHTML=savePrompt;
    }
  });
  for(const button of [...controls,el('prev'),el('next'),save]) button.disabled=false;
}

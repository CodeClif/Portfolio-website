import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inks, posterSize, renderPoster, rotateScene, scenes } from '../src/scripts/colour-press/poster.mjs';

test('three inks and three scenes produce nine self-contained posters', () => {
  assert.deepEqual(Object.values(inks).map(ink=>ink.hex),['#c52628','#faaf3b','#246644']);
  assert.deepEqual(posterSize,{width:640,height:820});
  const posters=new Set();
  for(let i=0;i<scenes.length;i++){
    for (const [key,ink] of Object.entries(inks)){
      const image=renderPoster(i,key);
      assert.ok(image.includes(scenes[i].title) && image.includes(ink.hex));
      assert.ok(!image.includes('undefined') && !image.includes('<image') && !image.includes('<script'));
      assert.ok(image.startsWith('<svg') && image.endsWith('</svg>'));
      posters.add(image);
    }
  }
  assert.equal(posters.size,9);
});
test('on-screen preview removes the caption mat without cropping the exported poster',()=>{
  assert.match(renderPoster(0,'gold',{preview:true}), /viewBox="0 0 640 760"/);
  assert.match(renderPoster(0,'gold'), /viewBox="0 0 640 820"/);
});
test('next and previous wrap around',()=>{
  assert.equal(rotateScene(0,-1),2);
  assert.equal(rotateScene(2,1),0);
  assert.equal(rotateScene(0,1),1);
});
test('the static gallery links to the art and ships within size budget',async ()=>{
  const base=process.env.DEPLOY_TARGET==='ipfs'?'/':'/Portfolio-website/';
  const read=path=>readFile(new URL(`../dist/${path}`,import.meta.url));
  const [listing,html,og]=await Promise.all([read('experiments/index.html'),read('experiments/colour-press/index.html'),read('og/colour-press.png')]);
  const page=html.toString();
  assert.ok(listing.toString().includes(`href="${base}experiments/colour-press/"`));
  assert.ok(page.includes('The Corner, Gold edition'));
  assert.match(page,/og\/colour-press\.png/);
  assert.deepEqual([og.readUInt32BE(16),og.readUInt32BE(20)],[1200,630]);
  assert.ok(gzipSync(html).length<25*1024);
  const scripts=[...page.matchAll(/<script type="module" src="([^"]+)"/g)].map(m=>m[1]);
  const sizes=await Promise.all(scripts.map(url=>read(url.slice(base.length)).then(bytes=>gzipSync(bytes).length)));
  assert.ok(scripts.some(url=>url.includes('colour-press')) && sizes.reduce((a,b)=>a+b,0)<16*1024);
});

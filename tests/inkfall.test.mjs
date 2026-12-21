import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { PALETTE, createWorld, editWorld, renderIsland, moveCursor, encodeCity, decodeCity, strokePoints } from '../src/scripts/inkfall/city.mjs';

test('each ink has a distinct rule; edits are immutable',()=>{
  const original=createWorld(), roof=original.cells.findIndex(c=>c.x===6&&c.y===6);
  const raised=editWorld(original,'raise',6,6);
  assert.equal(raised.cells[roof].building,original.cells[roof].building+1);
  assert.equal(raised.cells[roof].grove,original.cells[roof].grove);
  assert.equal(raised.sun,original.sun);
  const grown=editWorld(raised,'grow',6,6);
  assert.equal(grown.cells[roof].grove,original.cells[roof].grove+1);
  assert.equal(grown.cells[roof].building,raised.cells[roof].building);
  const lit=editWorld(grown,'sun',6,6);
  assert.deepEqual(lit.sun,{x:6,y:6});
  assert.equal(lit.cells,grown.cells);
  assert.notEqual(renderIsland(grown),renderIsland(lit));
  assert.deepEqual(createWorld(),original);
});
test('live effects stay out of the exported poster',()=>{
  const world=editWorld(createWorld(),'raise',6,6);
  assert.match(renderIsland(world,null,{mode:'raise',x:6,y:6}),/if-roof-pop/);
  assert.match(renderIsland(world,null,{mode:'sun',x:6,y:6}),/if-moon-pulse/);
  assert.doesNotMatch(renderIsland(world),/if-roof-pop|if-moon-pulse/);
});
test('the coastline rejects actions, and cursor movement is bounded',()=>{
  const w=createWorld();
  for(const point of [[-1,2],[11,11],[7.5,7],[20,20]])assert.equal(editWorld(w,'raise',...point),w);
  assert.deepEqual(moveCursor({x:6,y:6},-1,0),{x:5,y:6});
  assert.deepEqual(moveCursor({x:6,y:1},0,-1),{x:6,y:1});
  assert.deepEqual(Object.values(PALETTE),['#c52628','#faaf3b','#246644']);
});
test('the linked static city works as artwork before JS and respects its size budget',async()=>{
  const read=path=>readFile(new URL(`../dist/${path}`,import.meta.url));
  const [index,html,og]=await Promise.all([read('experiments/index.html'),read('experiments/inkfall/index.html'),read('og/inkfall.png')]);
  const base=process.env.DEPLOY_TARGET==='ipfs'?'/':'/Portfolio-website/';
  assert.ok(index.toString().includes(`href="${base}experiments/inkfall/"`));
  const page=html.toString();
  assert.match(page,/A terraced hillside city/);
  assert.match(page,/data-cell="6,6"/);
  assert.match(page,/og\/inkfall.png/);
  assert.deepEqual([og.readUInt32BE(16),og.readUInt32BE(20)],[1200,630]);
  assert.ok(gzipSync(html).length<28*1024);
  const js=[...page.matchAll(/<script type="module" src="([^"]+)"/g)].map(m=>m[1]);
  const sizes=await Promise.all(js.map(url=>read(url.slice(base.length)).then(bytes=>gzipSync(bytes).length)));
  assert.ok(js.some(url=>url.includes('inkfall'))&&sizes.reduce((a,b)=>a+b,0)<13*1024);
});

test('saved cities round-trip and invalid or off-island data cannot alter the terrain',()=>{
  const altered=editWorld(editWorld(editWorld(createWorld(),'raise',6,6),'grow',7,7),'sun',9,7);
  const encoded=encodeCity(altered);
  assert.ok(encoded.length<160);
  assert.deepEqual(decodeCity(encoded),altered);
  assert.equal(decodeCity(encoded.replace('9,7','99,7')),null);
  assert.equal(decodeCity(encoded.replace('9,7','0,0')),null);
  assert.equal(decodeCity(encoded+'a'),null);
  assert.equal(decodeCity('[0]'),null);
  const water=decodeCity(encoded.replace(/:[a-f0-9]{144}$/,':f'.padEnd(145,'0')));
  assert.equal(water.cells[0].hill,0);
  assert.equal(water.cells[0].building,0);
});
test('quick strokes sample intermediate points with a bounded workload',()=>{
  assert.deepEqual(strokePoints(null,{x:5,y:4}),[{x:5,y:4}]);
  const points=strokePoints({x:0,y:0},{x:48,y:0});
  assert.equal(points.length,12);
  assert.deepEqual(points[5],{x:24,y:0});
  assert.deepEqual(points.at(-1),{x:48,y:0});
  assert.equal(strokePoints({x:0,y:0},{x:1500,y:900}).length,32);
});

test('the original island retains its silhouette with varied roofs and stepped terraces',()=>{
  const island=renderIsland(createWorld());
  for(const style of ['gable','shop','terrace','hip'])assert.match(island,new RegExp('data-roof-style="'+style+'"'));
  assert.match(island,/data-terrace-step/);
  assert.match(island,/A terraced hillside city above emerald water/);
  assert.match(island,/viewBox="0 0 760 650"/);
});


test('the central block has a market hall and planted roof and still responds to all inks',()=>{
  const original=createWorld(), html=renderIsland(original);
  assert.match(html,/data-market-hall/);
  assert.match(html,/data-roof-courtyard/);
  const raised=editWorld(original,'raise',7,8);
  const grown=editWorld(raised,'grow',8,8);
  assert.match(renderIsland(raised),/data-market-hall/);
  assert.match(renderIsland(grown),/data-roof-courtyard/);
  assert.notEqual(renderIsland(original),renderIsland(editWorld(original,'sun',1,6)));
  assert.deepEqual(decodeCity(encodeCity(grown)),grown);
});

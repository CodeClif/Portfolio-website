import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {createHash, webcrypto} from 'node:crypto';
import vm from 'node:vm';
const worker = await readFile(new URL('../public/sw.js',import.meta.url),'utf8');
const root = new URL('../dist/',import.meta.url);
const manifest = JSON.parse(await readFile(new URL('offline-reading.json',root),'utf8'));
const sha = b=>createHash('sha256').update(b).digest('hex');
const pathFile = path => new URL(path.endsWith('/') || !path ? path+'index.html' : path, root);
test('build contains every reading page, PDF and exact verified assets within budget',async()=>{
  const paths=manifest.files.map(f=>f.path);
  assert.equal(manifest.pages,paths.filter(p=>!p||p.endsWith('/')).length);
  assert.equal(new Set(paths).size,paths.length);
  assert.ok(manifest.bytes<=5*1024*1024);
  for(const path of ['', 'cv/', 'notes/', 'about/', 'projects/pumply/', 'projects/forecast/', 'notes-index.json','downloads/clifford-james-cv.pdf']) assert.ok(paths.includes(path),path);
  for(const entry of await readdir(new URL('posts/',root),{withFileTypes:true})) if(entry.isDirectory())assert.ok(paths.includes('posts/'+entry.name+'/'));
  for(const {path,bytes,sha256} of manifest.files){
    assert.ok(!/\.(m4a|mp3|mp4|glb)$|^(world|race|battle|tiny-planet)\//.test(path),path);
    const data=await readFile(pathFile(path));
    assert.equal(data.length,bytes);assert.equal(sha(data),sha256);
  }
});
for (const prefix of [manifest.base]) {
  const scope='https://example.test'+prefix;
  const fixture = async () => {
    const all=new Map(), handlers={}, data=new Map();let offline=false, corrupt=false;
    for(const entry of manifest.files) data.set(new URL(entry.path,scope).href, await readFile(pathFile(entry.path)));
    const urlOf = input => typeof input==='string'?input:input.href||input.url;
    const caches = {
      async open(name){if(!all.has(name))all.set(name,new Map());const cache=all.get(name);return {
        async match(key){return cache.get(urlOf(key))?.clone();},
        async put(key,r){cache.set(urlOf(key),r.clone());},
        async keys(){return [...cache.keys()].map(url=>({url}));},
        async delete(key){return cache.delete(urlOf(key));},
        async add(key){const r=await fetchMock(key);if(!r.ok)throw Error('missing');await this.put(key,r);}
      };},
      async has(name){return all.has(name);},
      async keys(){return [...all.keys()];},
      async delete(name){return all.delete(name);},
      async match(key){for(const name of all.keys()){const r=await(await this.open(name)).match(key);if(r)return r;}}
    };
    async function fetchMock(input){
      if(offline)throw Error('offline');
      const url=urlOf(input);
      if(url===new URL('offline-reading.json',scope).href)return new Response(JSON.stringify(manifest),{headers:{'content-type':'application/json'}});
      const bytes=data.get(url);
      if(!bytes)return new Response('missing',{status:404});
      if(corrupt&&url.endsWith('.pdf'))return new Response('wrong release');
      return new Response(bytes,{headers:{'content-type':url.endsWith('/')?'text/html':'application/octet-stream'}});
    }
    const self={registration:{scope},clients:{claim:async()=>{}},skipWaiting(){},addEventListener(name,callback){handlers[name]=callback;}};
    const ctx=vm.createContext({self,caches,fetch:fetchMock,URL,Request,Response,Headers,crypto:webcrypto,Uint8Array,setTimeout,clearTimeout,Date,console});
    vm.runInContext(worker,ctx);
    return {ctx,all,caches,handlers, offline:value=>offline=value, corrupt:value=>corrupt=value,read:expression=>vm.runInContext(expression,ctx),navigate:async path=>{
      const wait=[];let promise;handlers.fetch({request:{url:new URL(path,scope).href,mode:'navigate',method:'GET',headers:new Headers()},waitUntil:p=>wait.push(p),respondWith:p=>promise=p});
      const r=await promise;await Promise.allSettled(wait);return r;
    }};
  };
  test(prefix+' complete snapshot, verified offline routes, and failure preserves snapshot', async()=>{
    const f=await fixture();
    // Install/first visit can retain article before a full opt-in.
    let r=await f.navigate('posts/notes-on-postgis/');assert.equal(r.status,200);
    assert.ok(await f.read('savedVisit(home.href+"posts/notes-on-postgis/")'));
    const state=await f.read('automaticReading()');assert.equal(state.pages,manifest.pages);assert.equal(state.bytes,manifest.bytes);
    const active=await f.read('readingState()');
    const again=await f.read('automaticReading()');assert.equal(again.savedAt,state.savedAt);
    await f.read('saveReading(false)');assert.equal((await f.read('readingState()')).name,active.name);
    f.corrupt(true);await assert.rejects(f.read('saveReading()'),/Build changed/);
    assert.equal((await f.read('readingState()')).name,active.name);
    f.offline(true);
    r=await f.navigate('cv/');assert.match(await r.text(),/<html data-clif-saved-response[^>]*>[\s\S]*Curriculum Vitae/);
    r=await f.navigate('posts/notes-on-postgis/');assert.match(await r.text(),/PostGIS/);
    r=await f.navigate('projects/pumply/');assert.match(await r.text(),/Pumply/);
    r=await f.navigate('never-saved/');assert.equal(r.status,503);assert.match(await r.text(),/This page isn’t saved yet/);
    const pdf=await f.read('readingMatch(new URL("downloads/clifford-james-cv.pdf",home).href)');assert.ok(pdf);
    const notes=await f.read('readingMatch(new URL("notes-index.json",home).href)');assert.ok(notes);
    await f.caches.delete(active.name);assert.equal(await f.read('readingStatus()'),null);
  });
}

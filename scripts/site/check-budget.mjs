// Production output only. No npm install, Playwright, WebGL or GPU required.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { checkSearch } from './check-search.mjs';

export async function checkBudget(build) {
  await checkSearch(build);
  assert.ok(!(await readdir(build)).includes('xiaoman-studio'));
  const room = await readFile(join(build,'nest/index.html'),'utf8');
  assert.ok(!/<meta\b[^>]*\bdata-preview/.test(room) && !room.includes('127.0.0.1:1314'));
  assert.ok(!room.includes('get("arrival")') && room.includes('role="progressbar"'));
  assert.ok(room.includes('noindex') && /id=["']?catalog/.test(room));
  for (const section of ['','blogs','moments','photos','features/city-spots']) {
    const html = await readFile(join(build,section,'index.html'),'utf8');
    const script = html.match(/<script\b[^>]*\bdata-nest=[^>]*>/)?.[0];
    assert.ok(script && !script.includes('data-preview'),section);
  }
  // Charge the only room for the entire cold scene, including its shared
  // companion and camera. Never count the compatibility redirect as a room.
  const nestDir = join(build,'nest');
  const redirect = await readFile(join(nestDir,'cascade','index.html'),'utf8');
  assert.ok(redirect.includes('location.replace') && !redirect.includes('id="world"'));
  assert.match(room,/id=["']?world/);
  assert.doesNotMatch(room,/<body[^>]*data-preview|Classic Nest|id="resident"/);
  const {room:entries,budgets}=JSON.parse(await readFile(new URL('../xiaoman/assets.json',import.meta.url)));
  const filesByKey=JSON.parse(room.match(/<script[^>]*\bid=["']?files\b[^>]*>([^<]+)</)?.[1]||'{}');
  const bytes=new Map(),published=new Set();
  for(const dir of ['nest','nest/cascade','models/xiaoman']){
    for(const file of await readdir(join(build,dir),{withFileTypes:true})){
      if(!file.isFile() || (dir!=='nest' && file.name==='index.html'))continue;
      if(dir==='models/xiaoman' && !file.name.startsWith('cascade.') && !file.name.endsWith('.glb'))continue;
      const source=await readFile(join(build,dir,file.name));
      // Count each fingerprint. A stale extra copy must never mask a regression.
      published.add(dir+'/'+file.name);
      const name=dir+'/'+file.name.replace(/\.[a-f0-9]{64}\./,'.');
      assert.ok(!bytes.has(name),'Duplicate output '+name);
      bytes.set(name,/\.(js|css|html)$/.test(name)?gzipSync(source).length:source.length);
    }
  }
  const sizesByKey={};
  for(const item of entries){
    const path=item.target||item.source;
    const url=filesByKey[item.key];
    assert.ok(url && url.replace(/\.[a-f0-9]{64}\./,'.').endsWith('/'+path),'Missing URL '+item.key);
    const fingerprint=url.slice(url.lastIndexOf('/')+1);
    assert.ok(published.has(path.slice(0,path.lastIndexOf('/')+1)+fingerprint),'Stale URL '+item.key);
    const size=bytes.get(path);
    assert.ok(size,'Missing output '+path);
    if(item.limitKiB)assert.ok(size<item.limitKiB*1024,path+' over budget at '+size);
    sizesByKey[item.key]=size;
  }
  const code=sizesByKey.world+sizesByKey.browser+sizesByKey.panels+bytes.get('nest/cascade/world.min.css');
  const total=[...bytes.values()].reduce((sum,n)=>sum+n,0);
  console.log('Nest code (gzip bytes)',code,'of',budgets.codeKiB*1024,'including assets',total,'of',budgets.totalMiB*1024**2);
  assert.ok(bytes.get('nest/index.html')<budgets.indexKiB*1024 && code<budgets.codeKiB*1024,'Room code budget');
  assert.equal(bytes.size,entries.length+2,'Unregistered room file');
  assert.ok(total<budgets.totalMiB*1024**2,'Cold Nest assets: '+total);
  const files = await readdir(join(build,'xiaoman'));
  assert.ok(!files.some(name => name.includes('studio')));
  const sizes = {};
  for (const file of files) {
    const name = file.split('.')[0];
    sizes[name] = gzipSync(await readFile(join(build,'xiaoman',file))).length;
  }
  assert.ok(sizes.motion < 5120 && sizes.extras <= 5*1024 && sizes.hover < 2560);
  const initial = sizes.pet + sizes.motion + sizes.drawing;
  assert.ok(initial <= 19*1024, 'Initial rig and controller size '+initial);
  const summon = ['pet','motion','drawing','life','days'].reduce((n,k)=>n+sizes[k],0);
  assert.ok(summon <= 36*1024, 'Summon size '+summon);
  console.log('Production excludes Studio. Summon and discoveries (gzip bytes)',summon,sizes.extras);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkBudget(process.argv[2] || 'public');

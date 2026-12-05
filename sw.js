const prefix='immune-frontline:'+self.registration.scope+':';
const version=prefix+'v17';
const shell=[
  './','./index.html','./style.css','./manifest.json','./icons/icon-192.png','./icons/icon-512.png',
  './js/main.js','./js/config.js','./js/game.js','./js/renderer.js','./js/characters.js',
  './js/input.js','./js/sensor.js','./js/cells.js','./js/pathogens.js','./js/combat.js','./js/boss.js',
  './js/geometry.js','./js/supply.js','./js/front.js','./js/metrics.js','./js/objectives.js','./js/ai.js','./js/stages.js','./js/maze.js','./js/audio.js','./js/storage.js'
];
const urls=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==version)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope)) return;
  if(request.mode!=='navigate'&&!urls.has(request.url)) return;
  event.respondWith(caches.open(version).then(async cache=>{
    const hit=await cache.match(request.mode==='navigate'?'./index.html':request);
    return hit??fetch(request);
  }));
});
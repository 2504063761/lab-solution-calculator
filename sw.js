const prefix='labmix:'+self.registration.scope+':';
const cacheName=prefix+'3af474c5d8e1d3e2';
const files=["LICENSE.txt", "app.js", "brand-wordmark.svg", "brand.css", "cells.css", "cells.js", "cfu.js", "engine-worker.js", "index.html", "materials.css", "materials.js", "mobile.css", "mobile.js", "pyodide-lock.json", "pyodide.asm.js", "pyodide.asm.wasm", "pyodide.js", "python_stdlib.zip", "sources.json", "splash.js", "style.css", "water.mp4", "water.png", "web.js", "install.html", "pwa.css", "icon180.png", "icon192.png", "icon512.png", "manifest.webmanifest"];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})));
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
  const name=url.pathname.slice(new URL(self.registration.scope).pathname.length)||'index.html';
  if(files.includes(name))e.respondWith(caches.open(cacheName).then(c=>c.match(name)).then(hit=>hit||fetch(e.request)));
});

'use strict';
const splash=(()=>{
  const layer=document.getElementById('loading');
  const video=layer.querySelector('video');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stop=new AbortController();
  let url,failed=false;
  const playback=new Promise(resolve=>{
    let settled=false;
    function done(fallback){
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      if(fallback){
        stop.abort();
        video.pause();
        video.hidden=true;
        layer.querySelector('img').hidden=false;
      }
      resolve();
    }
    const timer=setTimeout(()=>done(true),5400);
    if(reduced)return done(true);
    video.muted=true;
    video.onplaying=()=>video.classList.add('playing');
    video.onended=()=>done(false);
    video.onerror=()=>done(true);
    // Local WebView assets do not implement byte-range requests.
    fetch('water.mp4',{signal:stop.signal}).then(response=>{
      if(!response.ok)throw new Error('Missing movie');
      return response.arrayBuffer();
    }).then(bytes=>{
      if(settled)return;
      url=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
      video.src=url;
      return video.play();
    }).catch(()=>done(true));
  });
  function release(){
    stop.abort();
    video.pause();
    video.removeAttribute('src');
    if(url)URL.revokeObjectURL(url);
  }
  // Use the actual header throughout. Only the water is encoded in the movie.
  let title,startPose,callback;
  function placeTitle(){
    if(!title)return;
    title.style.transform='none';
    const home=title.getBoundingClientRect(),rect=video.getBoundingClientRect();
    const width=Math.min(home.width,home.height*7451.28/1018);
    if(!width||!rect.width)return;
    const dx=rect.left+rect.width/2-home.left-rect.width*263/1080;
    const dy=rect.top+rect.width*598/540-home.top-home.height/2;
    startPose='translate('+dx+'px,'+dy+'px) scale('+rect.width*263/540/width+')';
    title.style.transform=startPose;
  }
  function syncTitle(){
    if(!title||failed)return;
    const u=Math.max(0,Math.min(1,(video.currentTime-1.54)/.44));
    title.style.opacity=u*u*(3-2*u);
    if(u<1)callback=requestAnimationFrame(syncTitle);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(reduced||failed||video.hidden)return;
    title=document.querySelector('.brand-title');
    placeTitle();
    video.addEventListener("loadedmetadata",placeTitle,{once:true});
    window.addEventListener('resize',placeTitle);
    syncTitle();
  },{once:true});
  function clearTitle(){
    cancelAnimationFrame(callback);
    window.removeEventListener('resize',placeTitle);
    if(title){
      title.style.removeProperty('transform');
      title.style.removeProperty('opacity');
    }
  }
  async function revealHome(){
    cancelAnimationFrame(callback);
    window.removeEventListener('resize',placeTitle);
    if(video.hidden||!startPose){
      if(title)title.style.opacity=1;
      await layer.animate([{opacity:1},{opacity:0}],{duration:170}).finished.catch(()=>{});
      return;
    }
    const wave=document.createElement('div');
    const animations=[];
    function play(node,frames,duration,delay=0,easing='cubic-bezier(.33,0,.25,1)'){
      animations.push(node.animate(frames,{duration,delay,easing,fill:'both'}));
    }
    wave.className='launch-ripple';
    Object.assign(wave.style,{left:'50%',top:'44%'});
    wave.setAttribute('aria-hidden','true');
    const cancel=()=>animations.forEach(a=>a.cancel());
    try{
      document.body.append(wave);
      layer.classList.add('handoff');
      title.style.opacity=1;
      title.style.transform='none';
      play(video,[{opacity:1},{opacity:0}],192);
      play(layer,[{opacity:1},{opacity:0}],390,57,'ease-in-out');
      play(wave,[{opacity:0,transform:'translate(-50%,-50%) scale(.9)'},
        {opacity:.45,offset:.35},{opacity:0,transform:'translate(-50%,-50%) scale(3.5)'}],435);
      play(title,[{transform:startPose},{transform:'none'}],420,65,'cubic-bezier(.39,0,.22,1)');
      // Animate surfaces separately so opacity on a parent never cuts off backdrop blur.
      const active=document.querySelector('.module-panel:not([hidden])');
      const surfaces=[[document.querySelector('.header-actions'),290,4],
        [document.querySelector('.module-tabs'),340,5],
        [active.querySelector('.sidebar'),270,9],
        [active.querySelector('.worksheet'),315,10],
        [active.querySelector('.phone-actions'),350,10]];
      for(const [node,delay,lift] of surfaces){
        if(node)play(node,[{opacity:0,transform:'translateY('+lift+'px)'},{opacity:1,transform:'none'}],272,delay);
      }
      window.addEventListener('resize',cancel,{once:true});
      await Promise.all(animations.map(a=>a.finished.catch(()=>{})));
    }finally{
      window.removeEventListener('resize',cancel);
      cancel();
      wave.remove();
    }
  }
  return {async finish(){
    await playback;
    if(failed)return;
    if(!reduced&&layer.animate){
      try{await revealHome()}catch(error){console.warn(error)}
    }
    clearTitle();
    layer.remove();
    release();
  },fail(){
    failed=true;
    clearTitle();
    release();
    layer.textContent='启动失败，请检查网络并使用新版 Safari 或 Chrome 重试。';
    const retry=document.createElement('button');
    retry.textContent='重试';
    retry.onclick=()=>location.reload();
    layer.append(retry);
  }};
})();

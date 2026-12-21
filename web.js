window.Phone={
  async copy(text){
    try{await navigator.clipboard.writeText(text);reportOffline('已复制')}
    catch{window.prompt('长按复制结果',text)}
  },
  save(name,csv){
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;a.download=name||'配液表.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    finishExport(a.download);
  }
};
const readyLabel=document.getElementById('offline');
function reportOffline(text){
  if(readyLabel)readyLabel.textContent=text;
  else{
    const el=document.createElement('div');
    el.className='offline-toast';el.role='status';el.textContent=text;
    document.body.append(el);setTimeout(()=>el.remove(),4500);
  }
}
(async()=>{
  const failure='离线资源未就绪，请联网刷新';
  try{
    const sw=navigator.serviceWorker;
    const initial=!sw.controller;
    const reg=await sw.register('./sw.js',{updateViaCache:'none'});
    if(!reg.active&&reg.installing)reg.installing.addEventListener('statechange',e=>{
      if(e.target.state==='redundant'&&!reg.active)reportOffline(failure);
    });
    await sw.ready;
    if(initial||readyLabel){while(document.getElementById('loading'))await new Promise(r=>setTimeout(r,250));reportOffline('已可离线使用')}
  }catch{reportOffline(failure)}
})();
if(readyLabel&& (navigator.standalone||matchMedia('(display-mode: standalone)').matches))location.replace('./');
window.addEventListener('DOMContentLoaded',()=>{
  const help=document.getElementById('help');
  if(!help)return;
  help.addEventListener('click',()=>{
    const area=document.querySelector('.phone-version');
    const backup=document.createElement('button'),restore=document.createElement('button');
    backup.textContent='备份模板';restore.textContent='恢复模板';
    backup.onclick=()=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([localStorage.getItem('labmix-recipes')||'{}'],{type:'application/json'}));
      link.download='配液模板备份.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    };
    restore.onclick=()=>{
      const input=document.createElement('input');
      input.type='file';input.accept='.json';
      input.onchange=async()=>{
        const file=input.files[0];if(!file)return;
        try{
          if(file.size>5000000)throw Error();
          const data=JSON.parse(await file.text());
          if(!data||!Object.keys(data).length||!Object.entries(data).every(([key,value])=>{
            return /^[a-z0-9_-]+\.json$/i.test(key)&&typeof value==='string'&&typeof JSON.parse(value)==='object';
          }))throw Error();
          if(confirm('恢复会替换本机模板并重新加载，未保存的输入会丢失。继续吗？')){
            localStorage.setItem('labmix-recipes',JSON.stringify(data));location.reload();
          }
        }catch{alert('无法恢复，请检查备份文件和可用空间。')}
      };
      input.click();
    };
    area.append(backup,restore);
  });
});


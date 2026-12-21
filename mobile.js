'use strict';
let finishExport;
async function backgroundEngine(saved){
  const worker=new Worker('engine-worker.js');
  let next=0;
  const pending=new Map();
  function send(payload){
    return new Promise((resolve,reject)=>{
      const id=next++;
      pending.set(id,{resolve,reject});
      worker.postMessage({id,...payload});
    });
  }
  worker.onmessage=({data:{id,value,error}})=>{
    const call=pending.get(id);
    pending.delete(id);
    if(error)call.reject(new Error(error));else call.resolve(value);
  };
  worker.onerror=event=>{
    for(const call of pending.values())call.reject(new Error(event.message));
    pending.clear();
  };
  try{await send({saved})}
  catch(error){worker.terminate();throw error}
  return send;
}
async function bootPhone(){
  const key='labmix-recipes';
  const saved=localStorage.getItem(key)||'{}';
  let send;
  try{send=await backgroundEngine(saved)}
  catch(error){
    // Some Android WebViews cannot route worker requests to packaged assets.
    for(const src of ['pyodide.js','engine-worker.js']){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;script.onerror=reject;script.src=src;
        document.head.append(script);
      });
    }
    const execute=await createEngine(saved);
    send=({request})=>execute(request);
  }
  window.pywebview={api:new Proxy({}, {get:(_,method)=>async(...args)=>{
    const [reply,effects,recipes]=JSON.parse(await send({request:JSON.stringify([method,args])}));
    const data=JSON.stringify(recipes);
    if(data!==localStorage.getItem(key))localStorage.setItem(key,data);
    if(effects.copy) await Phone.copy(effects.copy);
    if(effects.csv){
      reply.data=await new Promise(resolve=>{finishExport=resolve;Phone.save(effects.name,effects.csv)});
    }
    return reply;
  }})};
  window.dispatchEvent(new Event('pywebviewready'));
}
switchModule('cells');
$('openCFU').classList.add('wide');
document.querySelector('.culture-toolbar').after($('openCFU'));
$('cellAvailable').placeholder='选填';
$('cellAvailable').parentElement.querySelector('label').textContent='可用原液（mL）';
$('cellConcentration').parentElement.querySelector('.hint').remove();
bootPhone().then(()=>splash.finish()).catch(e=>{
  console.error(e);
  splash.fail();
});
function labelRows(id,labels){
  const rows=$(id);
  new MutationObserver(()=>{
    for(const row of rows.children){
      if(!row.matches('.cell-grid,.culture-row'))continue;
      row.querySelectorAll(':scope > input').forEach((input,i)=>{
        const label=document.createElement('label');
        label.textContent=labels[i];
        input.replaceWith(label);
        label.append(input);
      });
    }
  }).observe(rows,{childList:true});
}
labelRows('cellGroups',['组名','孔数','活细胞数（个/孔）','加液量（µL/孔）']);
labelRows('cultures',['样品名','初始 OD','测定稀释倍数','OD 贡献比例']);
$('cellGroups').append($('cellGroups').firstElementChild);
for(const id of ['cellRows','materialResultRows','resultRows']){
  const rows=$(id);
  new MutationObserver(()=>{
    const headers=[...rows.closest('table').querySelectorAll('th')];
    for(const row of rows.children) Array.from(row.cells).forEach((td,i)=>{
      td.dataset.heading=headers[i]?.textContent||'';
    });
    if(rows.children.length){
      const panel=rows.closest('.module-panel');
      panel.classList.add('reading');
      if(panel.hidden)return;
      document.activeElement?.blur();
      window.scrollTo(0,0);
      revealPage(panel,true);
    }else{
      rows.closest('.module-panel').classList.remove('reading');
    }
  }).observe(rows,{childList:true});
}
for(const key of ['mix','materials']){
  const side=$(key+'Panel').querySelector('aside');
  const details=document.createElement('details');
  const summary=document.createElement('summary');
  summary.textContent=key==='mix'?'菌液模板':'材料模板';
  details.className='phone-templates glass';
  side.replaceWith(details);
  details.append(summary,side);
  details.addEventListener('toggle',()=>{
    stopMotion(side);
    if(details.open&&!details.closest('.module-panel').hidden)
      enter(side,'translateY(-9px) scaleY(.97)',200);
  });
  $(key==='mix'?'loadTemplate':'materialLoad').addEventListener('click',()=>{details.open=false;window.scrollTo(0,0)});
}

const materialFields=$('materialComponents');
function markNames(){
  for(const input of materialFields.querySelectorAll('input[data-field=name]'))input.placeholder='材料名称';
}
new MutationObserver(markNames).observe(materialFields,{childList:true});
markNames();
materialList.addEventListener('click',event=>showMaterialName(event.target.closest('.material-template')));
$('cellAdd').addEventListener('click',()=>cellGroups.lastElementChild.querySelector('input').focus());
// Keep each module's draft in the DOM while reviewing its results.
function editInputs(panel){
  panel.classList.remove('reading');
  window.scrollTo(0,0);
  revealPage(panel,false);
}
window.phoneBack=()=>{
  const panel=document.querySelector('.module-panel:not([hidden])');
  const library=panel.querySelector('details[open]');
  if(panel.classList.contains('reading'))editInputs(panel);
  else if(library)library.open=false;
  else return false;
  return true;
};
const groupsHead=$('cellAdd').parentElement;
groupsHead.querySelector('h2').textContent='每孔用量';
groupsHead.append($('cellGroupCount'));
$('stockHeading').textContent='原液信息';
$('cellExtra').previousElementSibling.textContent='额外预留（%）';
$('cellExtra').placeholder='10% 填 10';
$('cellExtra').nextElementSibling.remove();
$('cellAvailable').placeholder='选填';
$('cellConcentration').placeholder='如 1.99E+06';
const actions=[
  ['cells','cellAdd','添加组','cellCalculate','计算取液量'],
  ['materials','materialAdd','添加组分','materialCalculate','计算用量'],
  ['mix','addRow','添加样品','calculate','计算配液量']
];
for(const [key,add,label,calc,title] of actions){
  const panel=$(key+'Panel');
  const dock=document.createElement('div');
  dock.className='phone-actions';
  const edit=document.createElement('button');
  edit.className='edit-inputs';
  edit.textContent='修改输入';
  edit.onclick=()=>editInputs(panel);
  const copy=document.createElement('button');
  copy.className='primary copy-phone';
  copy.textContent='复制结果';
  copy.onclick=async()=>{
    if(key==='cells'){
      const lines=[$('cellSummary').textContent,...Array.from($('cellTotals').children,d=>d.innerText),
        $('cellBalance').textContent,'组名\t孔数\t活细胞数\t取原液(µL)\t补培养基(µL)\t配成(µL)',
        ...Array.from($('cellRows').rows,row=>Array.from(row.cells,c=>c.textContent).join('\t')),$('cellNote').textContent];
      await Phone.copy(lines.filter(Boolean).join('\n'));
    }else{
      const button=$(key==='mix'?'copyResult':'materialCopy');
      if(button.disabled)return;
      button.click();
    }
    return;
    copy.textContent='已复制';
    setTimeout(()=>copy.textContent='复制结果',1500);
  };
  $(add).textContent='＋ '+label;
  $(calc).textContent=title;
  dock.append($(add),$(calc),edit,copy);
  panel.append(dock);
  $(key+'Tab').addEventListener('click',()=>window.scrollTo(0,0));
}
$('cellAdd').addEventListener('click',()=>cellGroups.lastElementChild.scrollIntoView({block:'center'}));
$('cellResultHeading').textContent='取液清单';
$('cellCalculate').addEventListener('click',()=>document.activeElement?.blur(),true);
const helpVersion=document.createElement('p');
helpVersion.className='phone-version';
$('modalBody').after(helpVersion);
$('help').addEventListener('click',()=>{helpVersion.textContent='PWA · '+$('version').textContent});
$('help').addEventListener('click',()=>{
  const dialog=$('modal');
  if(!dialog.open)return;
  dialog.classList.add('phone-help');
  $('modalBody').textContent=$('modalBody').textContent
    .replace(/Ctrl [^。]+。/g,'')
    .replace('均在左侧操作','均在顶部的「菌液模板」中操作')
    .replace(/模板仍然?保存在 %LOCALAPPDATA%[^。]+。/,'模板保存在本机应用内。')
    .replace(/界面在本机 WebView2[^。]+。玻璃卡片[^。]+。/,'应用可离线使用。');
  $('modalBody').scrollTop=0;
  enter(dialog,'translateY(100%)',220);
});
$('modal').addEventListener('close',()=>{
  stopMotion($('modal'));
  $('modal').classList.remove('phone-help');
  helpVersion.textContent='';
});
document.addEventListener('focusin',e=>{
  if(e.target.matches('.module-panel input')){
    setTimeout(()=>{if(document.activeElement===e.target)e.target.scrollIntoView({block:'nearest'})},300);
  }
});


// Android-only feedback. Navigation itself always swaps modules immediately.
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const lightMotion=navigator.deviceMemory<=2 || navigator.hardwareConcurrency<=2;
const motions=new Map();
function stopMotion(node){
  motions.get(node)?.cancel();
  motions.delete(node);
}
function stopAllMotion(){
  for(const node of motions.keys())stopMotion(node);
  document.querySelectorAll('.departing-row').forEach(node=>node.remove());
}
function move(node,frames,ms,cleanup){
  stopMotion(node);
  if(reducedMotion.matches||!node.animate){cleanup?.();return}
  const animation=node.animate(frames,{duration:lightMotion?100:ms,easing:'cubic-bezier(.2,.72,.24,1)'});
  motions.set(node,animation);
  const done=()=>{
    if(motions.get(node)===animation)motions.delete(node);
    cleanup?.();
  };
  animation.finished.then(done,done);
}
function enter(node,transform,ms){
  move(node,[{opacity:.2,transform:lightMotion?'none':transform},{opacity:1,transform:'none'}],ms);
}
function revealPage(panel,results){
  stopAllMotion();
  if(panel.hidden||reducedMotion.matches)return;
  const selector=results?'.results':'.worksheet-inputs:not(.sidebar),.sidebar.worksheet-inputs > *';
  for(const node of panel.querySelectorAll(selector)){
    const box=node.getBoundingClientRect();
    if(box.height&&box.top<innerHeight&&box.bottom>0)
      enter(node,results?'translateY(13px)':'translateY(-13px)',180);
  }
}
const tabs=document.querySelector('.module-tabs');
tabs.addEventListener('click',stopAllMotion,true);
tabs.addEventListener('keydown',stopAllMotion,true);
reducedMotion.addEventListener('change',stopAllMotion);
for(const [button,list] of [['cellAdd','cellGroups'],['materialAdd','materialComponents'],['addRow','cultures']]){
  const rows=$(list);
  $(button).addEventListener('click',()=>{
    const row=rows.lastElementChild;
    if(row)enter(row,'translateY(-9px) scaleY(.88)',160);
  });
  // Let the existing handler commit deletion immediately, then animate a noninteractive copy.
  rows.addEventListener('click',event=>{
    const remove=event.target.closest('button.remove');
    if(!remove||remove.disabled||reducedMotion.matches||!remove.animate)return;
    stopAllMotion();
    const row=remove.parentElement;
    const index=Array.prototype.indexOf.call(rows.children,row);
    const box=row.getBoundingClientRect();
    const nextTop=row.nextElementSibling?.getBoundingClientRect().top;
    const ghost=row.cloneNode(true);
    remove.addEventListener('click',()=>{
      if(row.isConnected)return;
      const shell=document.createElement('div');
      shell.className='departing-row worksheet-inputs';
      shell.inert=true;
      shell.setAttribute('aria-hidden','true');
      Object.assign(shell.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
      shell.append(ghost);
      document.querySelector('.app').append(shell);
      move(shell,[{opacity:.9},{opacity:0,transform:lightMotion?'none':'translateY(-6px) scaleY(.65)'}],160,()=>shell.remove());
      if(nextTop==null||lightMotion)return;
      const next=rows.children[index];
      if(!next)return;
      const offset=nextTop-next.getBoundingClientRect().top;
      if(offset<=0)return;
      const visible=[];
      for(let i=index;i<rows.children.length;i++){
        const sibling=rows.children[i];
        if(sibling.getBoundingClientRect().top>innerHeight)break;
        visible.push(sibling);
      }
      for(const sibling of visible)
        move(sibling,[{transform:'translateY('+offset+'px)'},{transform:'none'}],160);
    },{once:true});
  },true);
}

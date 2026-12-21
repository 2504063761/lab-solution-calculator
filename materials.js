'use strict';

const materialState={recipe:null,current:null,profiles:[],result:null,revision:0,ready:false,
  initializing:false,storageError:null,calculating:false,libraryBusy:false,dirty:false,selected:''};
const materialList=$('materialTemplates');
const materialPreview=$('materialTemplatePreview');
const materialBasis={
  ww:{name:'w/w',total:'最终总质量',units:['g','mg','kg']},
  wv:{name:'w/v',total:'最终总体积',units:['mL','µL','L']},
  vv:{name:'v/v',total:'最终总体积',units:['mL','µL','L']},
  molar:{name:'摩尔浓度',total:'最终总体积',units:['mL','µL','L']},
  dilution:{name:'母液稀释',total:'最终总体积',units:['mL','µL','L']}
};
function materialBlank(){return {basis:'ww',total:'',unit:'g',solvent:'',mass_unit:'mg',components:[{name:'',percent:''}]};}
function materialStatus(message){$('materialStatus').textContent=message;}
function materialNotice(message) { showNotice('materialNotice', message); }
function materialRequest(){
  const molar=$('materialBasis').value==='molar',dilution=$('materialBasis').value==='dilution';
  const request={basis:$('materialBasis').value,total:$('materialTotal').value,unit:$('materialUnit').value,
    solvent:$('materialSolvent').value,components:materialState.recipe.components.map(row=>dilution?
      {name:row.name,stock_concentration:numberText(row.stock_concentration),stock_concentration_unit:row.stock_concentration_unit||'M',
        concentration:numberText(row.concentration),concentration_unit:row.concentration_unit||'mM'}:molar?
      {name:row.name,concentration:numberText(row.concentration),concentration_unit:row.concentration_unit||'μM',
        molar_mass:numberText(row.molar_mass),molar_mass_unit:row.molar_mass_unit||'g/mol'}:
      {name:row.name,percent:numberText(row.percent)})};
  if(molar)request.mass_unit=$('materialMassUnit').value;
  if(dilution)request.take_unit=$('materialTakeUnit').value;
  return request;
}
function materialCurrentLabel(){
  $('materialCurrent').textContent=materialState.current?`当前配方：${materialState.current.name}${materialState.dirty?'（已修改）':''}`:'当前配方：未保存';
  $('materialCurrent').title=$('materialCurrent').textContent;
}
function materialControls(){
  const locked=!materialState.ready||materialState.libraryBusy||!!materialState.storageError;
  $('materialCalculate').disabled=!materialState.ready||materialState.calculating;
  $('materialSaveAs').disabled=locked;
  $('materialUpdate').disabled=locked||!materialState.current;
  $('materialLoad').disabled=$('materialDelete').disabled=locked||!materialState.selected;
  $('materialCopy').disabled=$('materialExport').disabled=!materialState.result;
}
function materialHeaders(){
  const molar=$('materialBasis').value==='molar',dilution=$('materialBasis').value==='dilution';
  const names=dilution?['材料 / 母液','母液浓度','目标浓度','取母液体积','单位','配制操作']:molar?['材料 / 组分','目标浓度','摩尔质量','用量','单位','配制操作']:
    ['材料 / 组分',`目标浓度（% ${materialBasis[$('materialBasis').value].name}）`,'用量','单位','配制操作'];
  $('materialResultHeaders').replaceChildren(...names.map(value=>{const th=document.createElement('th');th.scope='col';th.textContent=value;return th;}));
}
function materialInvalidate(message='',markDirty=true){
  const stale=materialState.result!==null||$('materialResultBadge').textContent==='需重新计算';
  materialState.result=null;materialState.revision++;
  if(markDirty)materialState.dirty=true;
  $('materialResultRows').replaceChildren();$('materialEmpty').hidden=false;
  $('materialEmpty').querySelector('strong').textContent=stale?'输入已更改，请重新计算':'填写材料配方后计算';
  $('materialResultBadge').textContent=stale?'需重新计算':'待计算';$('materialResultBadge').className='badge';
  $('materialSummary').textContent='';
  $('materialDilutionWarning').hidden=true;$('materialDilutionWarning').textContent='';
  materialHeaders();materialControls();materialCurrentLabel();materialNotice(materialState.storageError);materialStatus(message);
}
function materialBasisLabels(preferredUnit=$('materialUnit').value){
  const basis=materialBasis[$('materialBasis').value],molar=$('materialBasis').value==='molar',dilution=$('materialBasis').value==='dilution';
  document.querySelector('.material-worksheet').classList.toggle('molar-mode',molar);
  document.querySelector('.material-worksheet').classList.toggle('dilution-mode',dilution);
  $('materialTotalLabel').textContent=basis.total;
  $('materialPercentLabel').textContent=molar||dilution?'目标浓度':`目标浓度（${basis.name}）`;
  $('materialMolarMassLabel').hidden=!molar;$('materialMassUnitLabel').hidden=!molar;
  $('materialStockLabel').hidden=!dilution;$('materialTakeUnitLabel').hidden=!dilution;
  $('percentHint').hidden=molar||dilution;
  $('materialInputHint').textContent=dilution?'母液须填摩尔浓度，不能直接填百分数。':molar?'摩尔质量按实际原料形式填写。':'';
  $('materialCalculate').textContent=dilution?'计算母液取量':'计算材料用量';
  $('materialUnit').replaceChildren(...basis.units.map(unit=>{const option=document.createElement('option');option.value=option.textContent=unit;return option;}));
  $('materialUnit').value=basis.units.includes(preferredUnit)?preferredUnit:basis.units[0];
}
function materialRenderRows(){
  const molar=$('materialBasis').value==='molar',dilution=$('materialBasis').value==='dilution';
  $('materialComponents').replaceChildren(...materialState.recipe.components.map((row,index)=>{
    const line=document.createElement('div');line.className='material-columns material-row';
    function inputField(key,label){
      const input=document.createElement('input');input.value=numberText(row[key]);input.autocomplete='off';
      input.dataset.field=key;input.setAttribute('aria-label',`第${index+1}组分 ${label}`);
      if(key!=='name'){input.inputMode='decimal';input.className='numeric-input';}else input.maxLength=120;
      input.addEventListener('input',()=>{row[key]=input.value;materialInvalidate();});
      input.addEventListener('focus',()=>line.scrollIntoView({block:'nearest',behavior:'instant'}));return input;
    }
    function unitField(key,label,options,initial){
      const select=document.createElement('select');select.dataset.field=key;
      select.setAttribute('aria-label',`第${index+1}组分 ${label}`);
      select.replaceChildren(...options.map(value=>{const option=document.createElement('option');option.value=option.textContent=value;return option;}));
      const aliases={'µM':'μM',uM:'μM','mol/L':'M','mmol/L':'mM','μmol/L':'μM','µmol/L':'μM','nmol/L':'nM'};
      const value=aliases[row[key]]||row[key];select.value=options.includes(value)?value:initial;row[key]=select.value;
      select.addEventListener('change',()=>{row[key]=select.value;materialInvalidate();});
      select.addEventListener('focus',()=>line.scrollIntoView({block:'nearest',behavior:'instant'}));return select;
    }
    line.append(inputField('name','材料名称'));
    if(dilution){
      const stock=document.createElement('div');stock.className='unit-field';stock.dataset.label='母液浓度';
      stock.append(inputField('stock_concentration','母液浓度'),unitField('stock_concentration_unit','母液浓度单位',['M','mM','μM','nM'],'M'));
      const concentration=document.createElement('div');concentration.className='unit-field';concentration.dataset.label='目标浓度';
      concentration.append(inputField('concentration','目标摩尔浓度'),unitField('concentration_unit','目标浓度单位',['M','mM','μM','nM'],'mM'));
      line.append(stock,concentration);
    }else if(molar){
      const concentration=document.createElement('div');concentration.className='unit-field';concentration.dataset.label='目标浓度';
      concentration.append(inputField('concentration','目标摩尔浓度'),unitField('concentration_unit','摩尔浓度单位',['M','mM','μM','nM'],'μM'));
      const mass=document.createElement('div');mass.className='unit-field material-molar-mass';mass.dataset.label='摩尔质量';
      mass.append(inputField('molar_mass','摩尔质量'),unitField('molar_mass_unit','摩尔质量单位',['g/mol','mg/mol'],'g/mol'));
      line.append(concentration,mass);
    }else {
      const percent = document.createElement('div');
      percent.className = 'unit-field percent-field';
      const unit = document.createElement('span');
      unit.className = 'fixed-unit';
      unit.textContent = '%';
      unit.setAttribute('aria-hidden','true');
      const value = inputField('percent','目标百分浓度');
      value.setAttribute('aria-describedby','percentHint');
      percent.append(value,unit);
      line.append(percent);
    }
    const remove=document.createElement('button');remove.type='button';remove.className='remove';remove.textContent='×';
    remove.setAttribute('aria-label',`删除第${index+1}组分`);remove.disabled=materialState.recipe.components.length===1;
    remove.addEventListener('click',()=>{materialState.recipe.components.splice(index,1);materialRenderRows();materialInvalidate();});
    line.append(remove);return line;
  }));
}
function materialApplyRecipe(data,profile=null){
  materialState.recipe=clone(data);materialState.current=profile?clone(profile):null;materialState.dirty=false;
  $('materialBasis').value=data.basis;materialBasisLabels(data.unit);
  $('materialTotal').value=numberText(data.total);$('materialSolvent').value=data.solvent||'';
  $('materialMassUnit').value=({'µg':'μg',ug:'μg'}[data.mass_unit]||data.mass_unit||'mg');
  $('materialTakeUnit').value=({'μL':'µL',uL:'µL'}[data.take_unit]||data.take_unit||'µL');
  $('materialTemplateName').value=profile?profile.name:'';
  materialRenderRows();$('materialComponents').scrollTop=0;materialInvalidate('',false);
}
function materialSelect(id){
  const row=[...materialList.children].find(item=>item.dataset.id===id);
  materialState.selected=row?.dataset.id||'';
  materialList.querySelector('[aria-selected=true]')?.setAttribute('aria-selected','false');
  if(row){
    row.setAttribute('aria-selected','true');
    materialList.setAttribute('aria-activedescendant',row.id);
  }else{
    materialList.removeAttribute('aria-activedescendant');
  }
  materialControls();
  return row;
}
function materialProfiles(profiles,selected=materialState.selected){
  const previous=materialState.selected,scroll=materialList.scrollTop;
  materialState.profiles=profiles;
  materialPreview.hidePopover();
  materialList.replaceChildren(...profiles.map((profile,index)=>{
    const row=document.createElement('div');
    row.className='material-template';
    row.id='material-template-'+index;
    row.dataset.id=profile.id;
    row.setAttribute('role','option');
    row.setAttribute('aria-selected','false');
    const name=document.createElement('span');
    name.className='material-template-name';
    name.textContent=profile.name;
    const grip=document.createElement('span');
    grip.className='material-template-grip';
    grip.setAttribute('aria-hidden','true');
    row.append(name,grip);
    return row;
  }));
  materialList.scrollTop=scroll;
  materialSelect(previous?selected:'');
  $('materialTemplateCount').textContent=`${profiles.length} 个模板`;materialControls();materialCurrentLabel();
}
function showMaterialName(row){
  const name=row?.firstElementChild;
  if(!name||name.scrollWidth<=name.clientWidth){
    materialPreview.hidePopover();
    return;
  }
  materialPreview.textContent=name.textContent;
  materialPreview.showPopover();
  const bounds=row.getBoundingClientRect();
  const width=materialPreview.offsetWidth,height=materialPreview.offsetHeight;
  materialPreview.tabIndex=materialPreview.scrollWidth>materialPreview.clientWidth?0:-1;
  // Prefer the space alongside the row; at narrow widths use the area above the list.
  const alongside=bounds.right+width+16<=document.documentElement.clientWidth;
  const left=alongside?bounds.right+4:Math.min(bounds.left,document.documentElement.clientWidth-width-8);
  const top=alongside?bounds.top:materialList.getBoundingClientRect().top-height;
  materialPreview.style.left=Math.max(8,left)+'px';
  materialPreview.style.top=Math.max(8,Math.min(top,innerHeight-height-8))+'px';
}
async function materialInitialize(){
  if(materialState.ready||materialState.initializing)return;
  materialState.initializing=true;
  try{
    const data=await call('materials_bootstrap');materialState.storageError=data.storage_error;
    materialState.ready=true;materialProfiles(data.profiles);materialNotice(materialState.storageError);
    materialStatus(materialState.storageError?'材料模板库读取失败，仍可填写配方并计算。':'');
  }catch(error){materialNotice(`材料模块初始化失败：${error.message}`);materialStatus('请重新启动程序后重试。');}
  finally{materialState.initializing=false;materialControls();}
}
async function materialCalculate(){
  if(!materialState.ready||materialState.calculating)return;
  const revision=materialState.revision,data=materialRequest();materialState.calculating=true;materialControls();materialNotice(materialState.storageError);
  try{
    const result=await call('materials_calculate',data);if(materialState.revision!==revision)return;
    materialState.result=result;
    $('materialResultHeaders').replaceChildren(...result.headers.map(value=>{const th=document.createElement('th');th.scope='col';th.textContent=value;return th;}));
    $('materialResultRows').replaceChildren(...result.rows.map(row=>{const tr=document.createElement('tr');row.forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});return tr;}));
    $('materialSummary').textContent=result.summary;
    $('materialDilutionWarning').textContent=(result.warnings||[]).join(' ');
    $('materialDilutionWarning').hidden=!(result.warnings||[]).length;
    $('materialEmpty').hidden=true;$('materialResultBadge').textContent='已计算';$('materialResultBadge').className='badge ready';
    if (!$('materialsPanel').hidden) $('materialResultHeading').closest('section').scrollIntoView({block:'nearest'});
    materialStatus('');
  }catch(error){
    if(materialState.revision!==revision)return;
    materialInvalidate('',false);
    calculationNotice('materialNotice', error, {
      basis:'materialBasis', total:'materialTotal', unit:'materialUnit', solvent:'materialSolvent',
      mass_unit:'materialMassUnit', take_unit:'materialTakeUnit'
    }, 'materialComponents', 'materialCalculateActions');
    $('materialResultBadge').textContent='检查输入';$('materialResultBadge').className='badge error';
    $('materialEmpty').querySelector('strong').textContent='请检查本次材料配方';
  }finally{materialState.calculating=false;materialControls();}
}
async function materialSaveTemplate(update=false){
  if(!materialState.ready||materialState.libraryBusy||materialState.storageError)return;
  const id=update?materialState.current?.id:null;if(update&&!id)return;
  const revision=materialState.revision,data=materialRequest(),name=$('materialTemplateName').value;materialState.libraryBusy=true;materialControls();materialNotice(null);
  try{
    const saved=await call('materials_save_template',name,data,id);
    materialState.current=clone(saved.profile);materialState.dirty=revision!==materialState.revision||$('materialTemplateName').value!==name;
    if(!materialState.dirty)$('materialTemplateName').value=saved.profile.name;
    materialProfiles(saved.profiles,saved.profile.id);
    materialStatus(materialState.dirty?'材料模板已保存；之后的输入更改尚未保存。':'材料模板已保存在本机。');
  }catch(error){materialNotice(error.message);materialStatus('保存未完成，已有模板和当前输入保留。');}
  finally{materialState.libraryBusy=false;materialControls();}
}
async function materialLoadTemplate(){
  const id=materialState.selected;if(!id||materialState.libraryBusy||materialState.storageError)return;
  const revision=materialState.revision;materialState.libraryBusy=true;materialControls();
  try{
    const data=await call('materials_load_template',id);materialProfiles(data.profiles,id);
    if(materialState.revision===revision){materialApplyRecipe(data.profile.recipe,data.profile);materialStatus('已调用材料模板，请核对配方后计算。');}
    else materialStatus('模板已读取；当前输入已更改，本次未替换。');
  }catch(error){materialNotice(error.message);}
  finally{materialState.libraryBusy=false;materialControls();}
}
async function materialDeleteTemplate(){
  const id=materialState.selected,profile=materialState.profiles.find(item=>item.id===id);
  if(!profile||materialState.libraryBusy||materialState.storageError)return;
  if(!await modal('删除材料模板',`删除“${profile.name}”？当前填写的材料配方和计算结果会保留。`,{confirm:'删除'}))return;
  materialState.libraryBusy=true;materialControls();
  try{
    const data=await call('materials_delete_template',id);
    if(materialState.current?.id===id){materialState.current=null;materialState.dirty=false;}
    materialProfiles(data.profiles);materialNotice(null);materialStatus('材料模板已删除，当前配方保留。');
  }catch(error){materialNotice(error.message);}
  finally{materialState.libraryBusy=false;materialControls();}
}
async function materialMoveTemplate(id,anchor,after){
  if(!id||id===anchor||materialState.libraryBusy||materialState.storageError)return;
  materialState.libraryBusy=true;
  materialControls();
  try{
    const data=await call('materials_move_template',id,anchor,after);
    materialProfiles(data.profiles);
    if(document.activeElement===materialList){
      materialList.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'});
    }
    materialNotice(null);
    materialStatus('材料模板顺序已保存。');
  }catch(error){materialNotice(error.message);}
  finally{materialState.libraryBusy=false;materialControls();}
}
function materialTemplateKeys(event){
  if(event.key==='Escape'){
    materialPreview.hidePopover();
    return;
  }
  if(event.ctrlKey||event.metaKey)return;
  if(event.key==='Enter'&&!event.altKey){
    event.preventDefault();
    materialLoadTemplate();
    return;
  }
  const rows=[...materialList.children],active=rows.findIndex(row=>row.dataset.id===materialState.selected);
  const direction={ArrowUp:-1,ArrowDown:1}[event.key];
  if(event.altKey){
    const anchor=rows[active+direction];
    if(direction&&active>=0&&anchor){
      event.preventDefault();
      materialMoveTemplate(materialState.selected,anchor.dataset.id,direction>0);
    }
    return;
  }
  let next;
  if(direction)next=active<0?(direction>0?0:rows.length-1):Math.min(rows.length-1,Math.max(0,active+direction));
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=rows.length-1;
  else if(event.key.length===1&&event.key!==' '){
    const candidates=rows.slice(active+1).concat(rows.slice(0,active+1));
    next=rows.indexOf(candidates.find(row=>row.textContent.toLowerCase().startsWith(event.key.toLowerCase())));
  }
  if(!rows[next])return;
  event.preventDefault();
  const row=materialSelect(rows[next].dataset.id);
  row.scrollIntoView({block:'nearest'});
  showMaterialName(row);
}
let materialDrag=null;
function materialDropTarget(x,y){
  materialList.querySelector('[data-drop]')?.removeAttribute('data-drop');
  const row=document.elementFromPoint(x,y)?.closest('.material-template');
  if(!row||row.dataset.id===materialDrag.id)return null;
  const bounds=row.getBoundingClientRect();
  row.dataset.drop=y>bounds.top+bounds.height/2?'after':'before';
  return row;
}
function scrollMaterialDrag(){
  if(!materialDrag?.started)return;
  const {x,y}=materialDrag, bounds=materialList.getBoundingClientRect();
  const scroll=materialList.scrollTop;
  if(x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom){
    if(y<bounds.top+18)materialList.scrollTop-=5;
    else if(y>bounds.bottom-18)materialList.scrollTop+=5;
  }
  if(materialList.scrollTop!==scroll)materialDropTarget(x,y);
  materialDrag.frame=requestAnimationFrame(scrollMaterialDrag);
}
materialList.addEventListener('pointerdown',event=>{
  const grip=event.target.closest('.material-template-grip');
  if(!grip||event.button!==0||materialDrag||materialState.libraryBusy||materialState.storageError||materialState.profiles.length<2)return;
  const row=grip.closest('.material-template');
  event.preventDefault();
  materialSelect(row.dataset.id);
  materialList.focus({preventScroll:true});
  materialDrag={id:row.dataset.id,pointer:event.pointerId,startY:event.clientY,x:event.clientX,y:event.clientY,started:false};
  materialPreview.hidePopover();
  grip.setPointerCapture(event.pointerId);
});
materialList.addEventListener('pointermove',event=>{
  if(materialDrag?.pointer!==event.pointerId)return;
  materialDrag.x=event.clientX;
  materialDrag.y=event.clientY;
  if(!materialDrag.started&&Math.abs(event.clientY-materialDrag.startY)>=5){
    materialDrag.started=true;
    materialList.classList.add('sorting');
    scrollMaterialDrag();
  }
  if(materialDrag.started)materialDropTarget(event.clientX,event.clientY);
});
function finishMaterialDrag(event){
  if(materialDrag?.pointer!==event.pointerId)return;
  const row=event.type==='pointerup'&&materialDrag.started?materialDropTarget(event.clientX,event.clientY):null;
  const id=materialDrag.id,after=row?.dataset.drop==='after';
  cancelAnimationFrame(materialDrag.frame);
  materialList.classList.remove('sorting');
  materialList.querySelector('[data-drop]')?.removeAttribute('data-drop');
  materialDrag=null;
  if(row)materialMoveTemplate(id,row.dataset.id,after);
}
['pointerup','pointercancel','lostpointercapture'].forEach(type=>{
  materialList.addEventListener(type,finishMaterialDrag);
});
async function materialUseResult(method){
  if(!materialState.result)return;
  try{const message=await call(method,materialState.result.id,materialRequest());if(message)materialStatus(message);}
  catch(error){materialNotice(error.message);}
}
function materialHelp(){
  const notes=materialState.result?.notes||[];
  const resultNotes=notes.length?'\n\n本次计算依据\n'+notes.join('\n'):'';
  if($('materialBasis').value==='dilution')return modal('母液稀释使用说明','填写最终总体积、材料名称、已确认的母液浓度和目标浓度。两端可分别选择 M、mM、μM、nM，结果可选 µL、mL、L。取母液体积 = 目标浓度 ÷ 母液浓度 × 最终总体积。\n\n例如母液 10 M，目标 2 mM，最终 3 mL，需取母液 0.6 µL，再按实际稀释液定容至 3 mL。30% 等百分浓度不会自动当作 10 M；须先确认实际摩尔浓度。取液量小于 1 µL 时提示核对移液器适用量程，可按需要先配中间液。\n\n多组分模式假定每种母液只提供其对应的目标组分，各自以同一最终体积计算。目标不能高于母液浓度，所需母液总体积不能超过最终体积。不计算反应消耗、降解或体积混合效应；溶剂以实际定容为准。\n\n母液、目标浓度和最终体积可留空保存模板；已有数值须有效，计算前必须补齐。修改任一浓度或单位会使旧结果失效。包含母液稀释的模板需使用 1.7.0 或更新版本。材料模板与菌液模板分别保存。'+resultNotes,{confirm:'关闭',cancel:false});
  return modal('材料配制使用说明','一、选择浓度口径\nw/w：组分质量占最终配方总质量的百分比。w/v：每 100 mL 最终配方中的组分质量，以 g 表示。v/v：液体组分体积占最终配方体积的百分比。摩尔浓度：M = mol/L，支持 M、mM、μM、nM。切换口径不会进行浓度的物理换算；跨口径换算需要相应密度等信息。\n\n二、填写最终总量与组分\n百分浓度 20% 填 20。摩尔浓度模式须为每种材料填写目标浓度、浓度单位、摩尔质量及其单位（g/mol 或 mg/mol），再选择 g、mg 或 μg 作为称量单位。摩尔质量应与实际使用的原料形式一致，例如盐或水合物，程序不代填。\n可添加多个组分，所有组分均以同一最终总量为分母。材料名称须填写；最终总量、目标浓度及摩尔质量可留空保存模板，计算前须补齐。溶剂 / 基质名称可留空，结果中统一显示为“溶剂 / 基质”。\n\n三、按结果配制\nw/w 按剩余质量补足溶剂或基质。w/v、v/v 与摩尔浓度模式均加入适量溶剂后定容至最终体积，不将固体质量当成体积，也不假设混合体积可直接相加。摩尔浓度模式按质量(g) = 浓度(mol/L) × 最终体积(L) × 摩尔质量(g/mol) 计算；mg/mol 转为 g/mol 时除以 1000。纯组分模式不判断溶解性、相容性、成胶性或纯度；使用母液时请选择“母液稀释”。\n\n四、独立模板与结果\n材料模板和菌液模板分别存储。两模块切换保留各自输入和结果；修改当前模块输入会使其旧结果失效。Ctrl + Enter 计算当前模块，Ctrl + S 保存当前模块模板。复制和 CSV 会附带浓度口径及配制说明。材料模板保存浓度口径、组分、总量、单位与溶剂名称。数值支持科学计数法。'+resultNotes,{confirm:'关闭',cancel:false});
}
const modules = ['mix', 'materials', 'cells'];
function switchModule(module) {
  if (!modules.includes(module) || $('modal').open || $('cfuDialog').open) return;
  document.body.dataset.module = module;
  for (const key of modules) {
    const active = key === module;
    $(key + 'Panel').hidden = !active;
    $(key + 'Tab').setAttribute('aria-selected', String(active));
    $(key + 'Tab').tabIndex = active ? 0 : -1;
  }
  $('openCFU').hidden = module !== 'mix';
  if (module === 'materials' && !materialState.ready) void materialInitialize();
}
for (const key of modules) {
  $(key + 'Tab').addEventListener('click', () => switchModule(key));
}
document.querySelector('.module-tabs').addEventListener('keydown', event => {
  const index = modules.indexOf(document.body.dataset.module);
  const next = {Home: 0, End: modules.length - 1, ArrowLeft: index - 1, ArrowRight: index + 1}[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const key = modules[(next + modules.length) % modules.length];
  switchModule(key);
  $(key + 'Tab').focus();
});
$('materialBasis').addEventListener('change',()=>{materialBasisLabels();materialRenderRows();materialInvalidate('浓度口径已切换；数值未换算，请核对总量、浓度和对应单位。');});
$('materialUnit').addEventListener('change',()=>materialInvalidate());
$('materialMassUnit').addEventListener('change',()=>materialInvalidate());
$('materialTakeUnit').addEventListener('change',()=>materialInvalidate());
['materialTotal','materialSolvent'].forEach(id=>$(id).addEventListener('input',()=>materialInvalidate()));
$('materialTemplateName').addEventListener('input',()=>{materialState.dirty=true;materialCurrentLabel();});
$('materialAdd').addEventListener('click',()=>{materialState.recipe.components.push({name:'',percent:''});materialRenderRows();materialInvalidate();$('materialComponents').lastElementChild.querySelector('input').focus();});
$('materialNew').addEventListener('click',()=>{materialSelect('');materialApplyRecipe(materialBlank());materialStatus('已新建空白材料配方。');});
$('materialCalculate').addEventListener('click',materialCalculate);
$('materialCopy').addEventListener('click',()=>materialUseResult('materials_copy_result'));
$('materialExport').addEventListener('click',()=>materialUseResult('materials_export_result'));
$('materialLoad').addEventListener('click',materialLoadTemplate);
materialList.addEventListener('click',event=>{
  const row=event.target.closest('.material-template');
  materialSelect(row?.dataset.id||'');
  if(row)materialList.focus({preventScroll:true});
});
materialList.addEventListener('dblclick',event=>{
  if(event.target.closest('.material-template-name'))materialLoadTemplate();
});
materialList.addEventListener('keydown',materialTemplateKeys);
materialList.addEventListener('pointerover',event=>{
  const row=event.target.closest('.material-template');
  if(!materialDrag&&!row?.contains(event.relatedTarget))showMaterialName(row);
});
materialList.addEventListener('pointerleave',event=>{
  if(!materialPreview.contains(event.relatedTarget))materialPreview.hidePopover();
});
materialPreview.addEventListener('pointerleave',()=>{
  if(document.activeElement!==materialPreview)materialPreview.hidePopover();
});
materialPreview.addEventListener('keydown',event=>{
  if(event.key==='Escape'){materialPreview.hidePopover();materialList.focus({preventScroll:true});}
});
materialList.addEventListener('blur',event=>{
  if(event.relatedTarget!==materialPreview)materialPreview.hidePopover();
});
document.addEventListener('click',event=>{
  if(materialList.contains(event.target)||materialPreview.contains(event.target))return;
  materialPreview.hidePopover();
  if(materialState.selected)materialSelect('');
});
$('materialSaveAs').addEventListener('click',()=>materialSaveTemplate(false));$('materialUpdate').addEventListener('click',()=>materialSaveTemplate(true));
$('materialDelete').addEventListener('click',materialDeleteTemplate);
document.addEventListener('keydown',event=>{
  if(document.body.dataset.module!=='materials'||$('modal').open||$('cfuDialog').open)return;
  if(event.ctrlKey&&event.key==='Enter'){event.preventDefault();materialCalculate();}
  if(event.ctrlKey&&event.key.toLowerCase()==='s'){event.preventDefault();materialSaveTemplate(!!materialState.current);}
});
materialApplyRecipe(materialBlank());
if(window.pywebview?.api)void materialInitialize();else window.addEventListener('pywebviewready',materialInitialize,{once:true});

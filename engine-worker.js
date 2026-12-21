'use strict';
async function createEngine(saved){
  const [py,source]=await Promise.all([
    loadPyodide({indexURL:new URL('.',location.href).href}),
    fetch('sources.json').then(r=>r.json())
  ]);
  const {engine,...modules}=source;
  py.FS.mkdir('upstream');
  for(const [file,code] of Object.entries(modules))py.FS.writeFile(file,code);
  py.globals.set('saved',saved);
  py.runPython(engine);
  return py.globals.get('execute');
}
if(typeof document==='undefined'){
  let execute;
  self.onmessage=async({data:{id,request,saved}})=>{
    try{
      if(id===0){
        importScripts('pyodide.js');
        execute=await createEngine(saved);
        postMessage({id});
      }else postMessage({id,value:execute(request)});
    }catch(e){postMessage({id,error:String(e)})}
  };
}

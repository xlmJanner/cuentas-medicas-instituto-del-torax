"use strict";
importScripts("engine.js?v=20261220-8","cruce.js?v=20261220-8","multicruce.js?v=20261220-8","asistencia.js?v=20261220-8");
self.onmessage=({data:{kind,sources,config}})=>{
 try{
  const total=sources.reduce((n,x)=>n+(x.base||x).rows.length,0);
  let completed=0;
  const progress=()=>{if(++completed%2500===0)postMessage({progress:Math.min(93,Math.floor(completed*93/total))});};
  const value=kind==="pair"?MedEngine.reconcile(sources,config,progress):kind==="many"?reconcileMany(sources,config.mode,MedEngine.compare,progress,config.clean):Asistencia.combine(sources,config.expand,progress);
  postMessage({progress:96});postMessage({value});
 }catch(e){postMessage({error:e.message});}
};

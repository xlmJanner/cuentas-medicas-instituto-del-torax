/* Comparación de cuentas. Disponible para los niveles 1 a 4. */
(() => {
  "use strict";
  const {str,fold,headerName,family,modeLabels}=MedEngine;
  function suggest(bases) {
    const [a,b] = bases;
    if (!a || !b) return {keys:[],fields:[]};
    const matches = [], taken = new Set();
    for (const [i,h] of a.headers.entries()) {
      const candidates = b.headers.map((v,j)=>({j,f:family(v),h:headerName(v)})).filter(x=>!taken.has(x.j));
      const exact = candidates.filter(x=>x.h===headerName(h));
      const same = candidates.filter(x=>x.f===family(h));
      const pick = exact.length === 1 ? exact[0] : same.length === 1 ? same[0] : null;
      if (pick) { matches.push({a:i,b:pick.j}); taken.add(pick.j); }
    }
    const key = matches.find(p=>family(a.headers[p.a])==="#0") || matches.find(p=>family(a.headers[p.a])==="#3") || matches[0];
    const fields = matches.filter(p=>p!==key).map(p=>{
      const f = family(a.headers[p.a]);
      return {...p, mode:f==="#4" ? "cop" : f==="#5" ? "date" : f==="#3" || f==="#0" ? "exact" : "text"};
    });
    return {keys:key?[key]:[],fields};
  }
  function checkConfig(bases, cfg) {
    if (bases.some(b=>!b)) throw Error("Carga las dos bases para ejecutar el cruce.");
    if (!cfg.keys.length) throw Error("Selecciona al menos un par de columnas como clave de cruce.");
    for (const [pairs, title] of [[cfg.keys,"clave"],[cfg.fields,"campo"]]) {
      const usedA=new Set(),usedB=new Set();
      for (const p of pairs) {
        if (!Number.isInteger(p.a) || !Number.isInteger(p.b) || p.a<0 || p.b<0 || p.a>=bases[0].headers.length || p.b>=bases[1].headers.length) throw Error("Completa las columnas de cada " + title + ".");
        if (usedA.has(p.a) || usedB.has(p.b)) throw Error("Cada columna se puede elegir una vez en los pares de " + title + ".");
        usedA.add(p.a); usedB.add(p.b);
        if (pairs===cfg.fields && !Object.hasOwn(modeLabels,p.mode)) throw Error("Selecciona un tipo de comparación válido.");
      }
    }
  }
  function numeric(value, mode) {
    let s=str(value).trim().replace(/^(?:COP\s*|\$\s*)+/i,"").trim();
    if (/^\(.+\)$/.test(s)) s="-"+s.slice(1,-1);
    const pattern=mode==="cop" ? /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/ : /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
    if (!pattern.test(s)) return null;
    if(mode==="cop") s=s.replace(/\./g,"").replace(",","."); else s=s.replace(/,/g,"");
    const neg=s[0]==="-", parts=s.replace(/^[+-]/,"").split(".");
    const integer=parts[0].replace(/^0+(?=\d)/,""), fraction=(parts[1]||"").replace(/0+$/,"");
    return (neg && (integer!=="0"||fraction) ? "-" : "") + integer + (fraction?"."+fraction:"");
  }
  function dateKey(value) {
    const t=str(value).trim().replace(/[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z)?$/,"");
    let p=t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if(!p){const d=t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/); if(!d)return null; p=[t,d[3],d[2],d[1]];}
    const y=+p[1],m=+p[2],d=+p[3];
    const day=new Date(Date.UTC(y,m-1,d));
    return y>=1000 && day.getUTCFullYear()===y && day.getUTCMonth()===m-1 && day.getUTCDate()===d ? day.toISOString().slice(0,10) : null;
  }
  function compare(left,right,mode,leftNumber,rightNumber) {
    const a=str(left), b=str(right);
    if(!a.trim() && !b.trim())return "empty";
    if(!a.trim() || !b.trim())return "different";
    if([a,b].some(v=>/^#(?:N\/A|REF!|DIV\/0!|VALUE!|NUM!|NAME\?|NULL!|SPILL!|CALC!)$/i.test(v.trim())))return "invalid";
    let x=a,y=b;
    if(mode==="text"){x=fold(a);y=fold(b);}
    if(mode==="date"){x=dateKey(a);y=dateKey(b);}
    if(mode==="cop"||mode==="decimal"){x=leftNumber!==undefined?numeric(leftNumber,"decimal"):numeric(a,mode);y=rightNumber!==undefined?numeric(rightNumber,"decimal"):numeric(b,mode);}
    return x===null||y===null ? "invalid" : x===y ? "equal" : "different";
  }
  function reconcile(bases, cfg, progress) {
    checkConfig(bases,cfg);
    const groups=new Map(), items=[];
    for (const side of [0,1]) {
      const base=bases[side];
      for (const [index,row] of base.rows.entries()) {
        progress?.();
        const parts=cfg.keys.map((p,i)=>{const v=str(row.v[side?p.b:p.a]).trim();return cfg.clean&&!i?v.replace(/[^\p{L}\p{N}]/gu,""):v;});
        const missing=parts.some(x=>x==="");
        const id=missing?null:JSON.stringify(parts);
        let group=missing ? null : groups.get(id);
        if(!group){
          group={key:parts, rows:[[],[]], status:"", checks:[]};
          items.push(group); if(!missing)groups.set(id,group);
        }
        group.rows[side].push(index);
        if(missing)group.status="missing";
      }
    }
    for(const g of items){
      const [a,b]=g.rows;
      if(g.status==="missing") continue;
      if(a.length>1||b.length>1){g.status="duplicate";continue;}
      if(!a.length||!b.length){g.status=a.length?"onlyA":"onlyB";continue;}
      if(!cfg.fields.length){g.status="present";continue;}
      const av=bases[0].rows[a[0]].v,bv=bases[1].rows[b[0]].v;
      g.checks=cfg.fields.map(p=>compare(av[p.a],bv[p.b],p.mode,bases[0].rows[a[0]].numeric?.[p.a],bases[1].rows[b[0]].numeric?.[p.b]));
      g.status=g.checks.includes("different")?"different":g.checks.some(c=>c!=="equal")?"review":"equal";
    }
    return items;
  }
  function counts(items) {
    const out={both:0,onlyA:0,onlyB:0,different:0,review:0};
    for(const g of items){
      if(g.rows[0].length && g.rows[1].length)out.both++;
      else if(g.status!=="missing")out[g.rows[0].length?"onlyA":"onlyB"]++;
      if(g.status==="different")out.different++;
      if(["missing","duplicate","review"].includes(g.status))out.review++;
    }
    return out;
  }
  function isVisible(g,filter) {
    if(!filter||filter==="all")return true;
    if(filter==="both")return g.rows.every(r=>r.length);
    if(filter==="onlyA"||filter==="onlyB"){const s=filter==="onlyB"?1:0;return g.status!=="missing" && !!g.rows[s].length&&!g.rows[1-s].length;}
    if(filter==="attention")return ["duplicate","missing","review"].includes(g.status);
    return g.status===filter;
  }
  function auditRows(base,col,mode) {
    if (mode==="all") return base.rows;
    const value = row => str(row.v[col]).trim();
    if (mode==="missing") return base.rows.filter(row=>value(row)==="");
    const seen = new Set(), repeated = new Set();
    for (const row of base.rows) {
      const key=value(row);
      if (!key) continue;
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
    return base.rows.filter(row=>repeated.has(value(row)));
  }
  Object.assign(MedEngine,{suggest,checkConfig,numeric,dateKey,compare,reconcile,counts,isVisible,auditRows});
})();

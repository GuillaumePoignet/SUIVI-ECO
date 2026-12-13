function parseCSV(raw){
 const lines=String(raw).replace(/^\uFEFF/,'').split(/\r?\n/);
 const meta=lines.filter(x=>x.startsWith('#')).join('\n');
 const body=lines.filter(x=>x.trim()&&!x.startsWith('#')).join('\n');
 const matrix=[];let row=[],cell='',quoted=false;
 for(let i=0;i<body.length;i++){const c=body[i];if(c==='"'){if(quoted&&body[i+1]==='"'){cell+='"';i++;}else if(quoted||cell==='')quoted=!quoted;else cell+=c;}else if(c===';'&&!quoted){row.push(cell);cell='';}else if(c==='\n'&&!quoted){row.push(cell);matrix.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('CSV : guillemets non fermés');if(cell!==''||row.length){row.push(cell);matrix.push(row);}
 const columns=matrix.shift()||[];if(!columns.length||new Set(columns).size!==columns.length)throw Error('En-tête CSV invalide');
 const rows=matrix.filter(r=>r.length===columns.length).map(r=>Object.fromEntries(columns.map((k,i)=>[k,r[i]])));
 return {columns,rows,meta,invalid:matrix.length-rows.length};
}

function numeric(v){if(v==null||String(v).trim()==='')return null;const n=Number(String(v).trim().replace(',','.'));return Number.isFinite(n)?n:null;}

function period(r){return r.annee&&r.periode?r.annee+'-'+r.periode:r.annee||r.periode||'';}

function timeIndex(t){let m;if(/^\d{4}$/.test(t))return +t;if((m=t.match(/^(\d{4})-T([1-4])$/)))return +m[1]+(+m[2]-1)/4;if((m=t.match(/^(\d{4})-M?(0[1-9]|1[0-2])$/)))return +m[1]+(+m[2]-1)/12;if(/^\d{4}-\d{2}-\d{2}$/.test(t)){const d=new Date(t+'T00:00:00Z');if(Number.isFinite(+d)&&d.toISOString().slice(0,10)===t)return d.getUTCFullYear()+(+d-Date.UTC(d.getUTCFullYear(),0,1))/(Date.UTC(d.getUTCFullYear()+1,0,1)-Date.UTC(d.getUTCFullYear(),0,1));}return NaN;}

function extractSeries(data,spec){
 const key=spec.column||'valeur',filters=spec.filters||{};
 if(!data.columns.includes(key)||(!data.columns.includes('annee')&&!data.columns.includes('periode'))||Object.keys(filters).some(k=>!data.columns.includes(k)))throw Error('Schéma incompatible');
 const selected=data.rows.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));
 const points=[],seen=new Set(),units=new Set();let ignored=0;
 for(const r of selected){const t=period(r),x=timeIndex(t),v=numeric(r[key]);if(!Number.isFinite(x)||v===null){ignored++;continue;}if(seen.has(t))throw Error('Série ambiguë : plusieurs valeurs pour '+t);seen.add(t);const u=spec.unit||r.unite||'';units.add(u);points.push({t,x,v});}
 if(units.size>1)throw Error('Unités incompatibles');if(!points.length)throw Error('Aucune observation pour la sélection exacte');
 points.sort((a,b)=>a.x-b.x);return {points,unit:[...units][0],ignored};
}

function extractionDate(meta){const lines=String(meta).split('\n');for(let i=0;i<lines.length;i++){const l=lines[i];if(/extrait|extraction|récupér|recuper|télécharg|telecharg/i.test(l)){const s=l+' '+(lines[i+1]||'');let m=s.match(/(?:extrait|extraction|récupér\w*|recuper\w*|télécharg\w*|telecharg\w*)[^0-9]{0,50}(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/i);if(m)return m[1].includes('/')?m[1].split('/').reverse().join('-'):m[1];}}return null;}

function freshness(last,freq,now=new Date()){const x=timeIndex(last);if(!Number.isFinite(x))return null;const y=now.getUTCFullYear()+now.getUTCMonth()/12;const limit={mensuel:4,trimestriel:8,annuel:24}[freq];return limit?Math.max(0,Math.round((y-x)*12))>limit:null;}

function deriveAnnual(spec,series){
 const arity={diff:2,ratio:2,diffRatio:3}[spec.operation];
 if(!arity||series.length!==arity||series.some(s=>!s||!Array.isArray(s.points)||s.unit!=='MEUR'))throw Error('Séries annuelles en millions d’euros courants requises');
 const maps=series.map(s=>{const m=new Map();for(const p of s.points){if(!/^\d{4}$/.test(p.t)||!Number.isFinite(p.v))throw Error('Période ou valeur incompatible');if(m.has(p.t))throw Error('Doublon annuel');m.set(p.t,p.v);}return m;});
 const points=[];let ignored=0;
 for(const t of [...maps[0].keys()].sort()){if(!maps.every(m=>m.has(t))){ignored++;continue;}const [a,b,c]=maps.map(m=>m.get(t));const den=spec.operation==='ratio'?b:spec.operation==='diffRatio'?c:null;if(den!==null&&den<=0){ignored++;continue;}const v=spec.operation==='diff'?a-b:spec.operation==='ratio'?100*a/b:100*(a-b)/c;if(!Number.isFinite(v)){ignored++;continue;}points.push({t,x:+t,v});}
 if(!points.length)throw Error('Aucune année commune exploitable');
 return {points,unit:spec.operation==='diff'?'MEUR':'pct',ignored};
}

const EcoCore={deriveAnnual,parseCSV,numeric,period,timeIndex,extractSeries,extractionDate,freshness};
if(typeof module!=='undefined'&&module.exports)module.exports=EcoCore;else globalThis.EcoCore=EcoCore;

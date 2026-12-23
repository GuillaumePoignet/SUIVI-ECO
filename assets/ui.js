'use strict';
/* SUIVI-ECO - couche d'interface commune : gabarit de page, graphes,
   panneaux generiques (cartes, classement, explorateur) et demarrage. */

let heureGravure=null,heureLecture=null,echecLecture=false,mnt=null,gradN=0;

/* ---------- primitives de trace ---------- */
function nfAuto(v){
  if(Math.abs(v)>=1000)return nf0.format(Math.round(v));
  if(Math.abs(v)>=10)return Number.isInteger(v)?nf0.format(v):nf1.format(v);
  return Math.abs(v)>=1&&Number.isInteger(v)?nf0.format(v):nf2.format(v);
}
function grilleYc(svg,y0,y1,Y,gL,W,gR,div){
  div=div||1;
  const et=y1-y0;let pas=et/6;
  for(const p of [0.01,0.02,0.05,0.1,0.2,0.25,0.5,1,2,2.5,5,10,20,25,50,100,200,250,500,1000,2000,2500,5000,10000,20000,25000,50000,100000,200000,500000]){if(et/p<=7){pas=p;break;}}
  /* Au-dela de la liste (millions de dollars, par exemple) : un pas rond de la meme forme, 1, 2, 2,5 ou 5 fois une puissance de dix. */
  if(et/pas>7||pas===et/6){const m=Math.pow(10,Math.floor(Math.log10(et/7)));for(const k of [1,2,2.5,5,10]){if(et/(k*m)<=7){pas=k*m;break;}}}
  for(let v=Math.ceil(y0/pas)*pas;v<=y1+1e-9;v+=pas){
    const zero=Math.abs(v)<1e-9;
    svg.appendChild(el('line',{x1:gL,x2:W-gR,y1:Y(v),y2:Y(v),stroke:zero?'#CBD2DE':'var(--ligne2)','stroke-width':1}));
    const t=el('text',{x:gL-10,y:Y(v)+4,'text-anchor':'end','font-size':13,fill:'var(--muet)','font-family':'Public Sans'});
    t.textContent=nfAuto(v/div);svg.appendChild(t);
  }
}
function grilleXc(svg,x0,x1,X,H,gB){
  const et=Math.max(1,x1-x0);let pas=1;
  for(const p of [1,2,5,10,20,25,50]){if(et/p<=9){pas=p;break;}}
  for(let v=Math.ceil(x0/pas)*pas;v<=x1+1e-9;v+=pas){
    const t=el('text',{x:X(v),y:H-11,'text-anchor':'middle','font-size':13,fill:'var(--muet)','font-family':'Public Sans'});
    t.textContent=v;svg.appendChild(t);
  }
}
function degrade(svg,id,couleur){
  const defs=el('defs',{}),g=el('linearGradient',{id,x1:0,y1:0,x2:0,y2:1});
  const s1=el('stop',{offset:'0%','stop-color':couleur,'stop-opacity':0.12});
  const s2=el('stop',{offset:'100%','stop-color':couleur,'stop-opacity':0});
  g.appendChild(s1);g.appendChild(s2);defs.appendChild(g);svg.appendChild(defs);
}
function etiquetteFin(svg,x,y,txt,couleur){
  const t=el('text',{x:x-8,y:y-12,'text-anchor':'end','font-size':14,'font-weight':700,fill:couleur,'font-family':'Public Sans','paint-order':'stroke',stroke:'#fff','stroke-width':4});
  t.textContent=txt;svg.appendChild(t);
}

/* ---------- composant courbe (svg + infobulle + curseur) ---------- */
/* ---------- telecharger (audit du 17/12/2026) ----------
   Chaque panneau donne ses donnees en tableur : le graphique tel qu'affiche, et
   le fichier source du depot avec son en-tete (source, millesime, controles).
   Separateur point-virgule et virgule decimale : le tableur francais l'ouvre
   tel quel. */
function champTableur(v){v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}
function nombreTableur(v){return (typeof v==='number'&&isFinite(v))?String(+v.toPrecision(12)).replace('.',','):'';}
function nomTableur(t){return (String(t||'donnees').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,70)||'donnees')+'.csv';}
function telechargerTexte(nom,texte){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+texte],{type:'text/csv;charset=utf-8'}));
  a.download=nom;document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},2000);
}
function lienTelecharger(sec,lib,titre,fn){
  if(!sec)return;
  let bar=sec.querySelector(':scope > .corps > .telech, :scope > .telech');
  if(!bar){bar=document.createElement('p');bar.className='telech';bar.innerHTML='<span>Télécharger en tableur :</span>';(sec.querySelector(':scope > .corps')||sec).appendChild(bar);}
  const b=document.createElement('button');b.type='button';b.className='lienbtn';b.textContent=lib;b.title=titre||'';
  b.addEventListener('click',fn);bar.appendChild(b);
}
/* Les lignes de l'en-tete qui disent d'ou vient le fichier : source, extraction, actualisation. */
function lignesSource(txt){
  const L=String(txt||'').split(/\r?\n/).filter(l=>l.startsWith('#'));
  const out=[];let dans=false;
  for(const l of L){
    if(/^#\s*(SOURCE|Source|ACTUALISE|REVISION|Idbanks|Fichiers)/.test(l)){dans=true;out.push(l);continue;}
    if(dans&&/^#\s{2,}/.test(l)){out.push(l);continue;}
    dans=false;
  }
  return out.slice(0,14);
}
function titrePanneau(sec){const h=sec&&sec.querySelector('h2, summary .lib');return h?h.textContent.trim():'';}
function enteteTableur(sec,lignes){
  const t=['# '+champTableur(titrePanneau(sec))].concat(lignes.filter(Boolean).map(l=>'# '+champTableur(l)));
  for(const s of (sec&&sec._sources)||[])t.push(champTableur(s));
  t.push('# Exporté du site SUIVI-ECO le '+new Date().toLocaleDateString('fr-FR')+' (dépôt DEPOT-AGENT-ECO)');
  return t.join('\n')+'\n\n';
}

function composantCourbe(host){
  const bloc=document.createElement('div');
  bloc.innerHTML='<div class="chartbox"><svg viewBox="0 0 1000 400" role="img"></svg><div class="tip" hidden></div></div>'+
    '<div class="explore"><div class="valSel" hidden></div>'+
    '<div class="curseur"><label>Choisir une période</label><input type="range" min="0" max="0" value="0" step="1">'+
    '<span class="exp-an"></span></div></div>'+
    '<p class="metaC"></p>';
  host.appendChild(bloc);
  lienTelecharger(host.closest('.panneau'),'ce graphique','Les valeurs affichées, période par période',function(){
    const sec=bloc.closest('.panneau');
    const corps=['periode;valeur'].concat(pts.map(p=>champTableur(p.t)+';'+nombreTableur(p.v))).join('\n');
    telechargerTexte(nomTableur(titrePanneau(sec)+' '+(ctx.lib||'')),enteteTableur(sec,['Sélection : '+(ctx.lib||''),'Unité : '+(ctx.u||''),ctx.meta||''])+corps+'\n');
  });
  const box=bloc.querySelector('.chartbox'),svg=box.querySelector('svg'),tip=box.querySelector('.tip');
  const slider=bloc.querySelector('input'),expAn=bloc.querySelector('.exp-an'),meta=bloc.querySelector('.metaC');
  const expVal={innerHTML:'',textContent:''};
  const valSel=bloc.querySelector('.valSel');
  const W=1000,H=400,gL=104,gR=24,gT=26,gB=40;
  let pts=[],ctx={},X=null,Y=null,pinL=null,pinC=null;
  function majPin(){
    if(!pinL)return;
    const p=pts[+slider.value];
    if(!p){pinL.setAttribute('visibility','hidden');pinC.setAttribute('visibility','hidden');expAn.textContent='';expVal.textContent='';if(valSel)valSel.hidden=true;return;}
    const x=X(p.x);
    pinL.setAttribute('x1',x);pinL.setAttribute('x2',x);pinL.setAttribute('visibility','visible');
    pinC.setAttribute('cx',x);pinC.setAttribute('cy',Y(p.v));pinC.setAttribute('visibility','visible');
    expAn.textContent=libPeriodeMaj(p.t);
    const f=fmtU(p.v,ctx.u);
    /* La periode est rappelee dans la ligne de valeur : le curseur seul ne dit
       pas assez fort de quelle annee on parle. */
    expVal.innerHTML='';
    if(valSel){
      /* Une unite bavarde - « devise par euro » - allongeait le cadre : on garde
         le nombre en grand et on renvoie l'unite sous le chiffre. */
      const m=String(f.court).match(/^([\d\s.,−-]+)\s*(.*)$/);
      const nb=m?m[1].trim():f.court, un=m?m[2]:'';
      valSel.innerHTML='<span class="p">'+ech(libPeriodeMaj(p.t))+'</span>'+
        '<span class="v">'+ech(nb)+(un&&un.length<=3?' '+ech(un):'')+'</span>'+
        '<span class="l">'+ech([(un&&un.length>3?un:''),ctx.lib].filter(Boolean).join(' · '))+'</span>';
      valSel.hidden=false;
    }
  }
  slider.addEventListener('input',majPin);
  function libelleAxes(){
    /* L'unite se lit horizontalement, au-dessus de l'axe : un texte tourne se
       superposait aux graduations. */
    const u=String(ctx.u||'').toLowerCase();
    let uy=ctx.uniteY||(/pct|%/.test(u)?'en %':(/meur|millions d/.test(u)?'en milliards d’euros':
      (/millier/.test(u)?'en milliers':(/^euros?$|^eur$/.test(u)?'en euros':(ctx.u?pretty(ctx.u):'')))));
    if(ctx.uniteY)uy=ctx.uniteY;
    if(/millions d’euros/.test(uy))uy=uy.replace('millions','milliards');
    if(uy){
      const ty=el('text',{x:6,y:gT-6,'font-size':12.5,fill:'var(--muet)','font-weight':600});
      ty.textContent=uy;svg.appendChild(ty);
    }
    /* Pas d'etiquette « annee » : l'axe horizontal d'une serie temporelle se
       comprend sans qu'on l'ecrive, et le mot se cognait aux graduations. */
    if(ctx.uniteX&&ctx.uniteX!=='année'){
      const tx=el('text',{x:W-gR,y:H-2,'text-anchor':'end','font-size':12,fill:'var(--muet)','font-weight':600});
      tx.textContent=ctx.uniteX;svg.appendChild(tx);
    }
  }

  function dessiner(){
    svg.innerHTML='';tip.hidden=true;pinL=null;pinC=null;
    if(pts.length<2){
      const t=el('text',{x:24,y:44,'font-size':13,fill:'#98A2B3'});
      if(pts.length===1){
        const f=fmtU(pts[0].v,ctx.u);
        t.setAttribute('font-size',15);t.setAttribute('fill','#26346B');
        t.textContent=libPeriodeMaj(pts[0].t)+' : '+f.court+' — une seule date publiée pour cette sélection.';
      }else t.textContent='Aucune valeur publiée pour cette sélection.';
      svg.appendChild(t);expAn.textContent='';expVal.textContent='';return;
    }
    const x0=pts[0].x,x1=pts[pts.length-1].x;
    X=x=>gL+(x-x0)*(W-gL-gR)/(x1-x0);
    let mn=Infinity,mx=-Infinity;
    for(const p of pts){if(p.v<mn)mn=p.v;if(p.v>mx)mx=p.v;}
    const estPct=/pct|%/.test(String(ctx.u||'').toLowerCase());
    const pad=(mx-mn)*0.03||Math.abs(mx)*0.01||1;
    /* L'axe part de zero quand la serie s'en approche - une masse comme le PIB -
       mais pas quand elle oscille autour d'un niveau : un cours de change entre
       1,13 et 1,15 serait ecrase tout en haut d'un axe partant de zero. */
    const colleAZero=(mn>=0&&mn<=mx*0.35);
    const y0=(mn<0||estPct||!colleAZero)?mn-pad:0, y1=mx+pad;
    Y=v=>gT+(y1-v)*(H-gT-gB)/(y1-y0);
    grilleYc(svg,y0,y1,Y,gL,W,gR,/meur|millions d/.test(String(ctx.u||'').toLowerCase())?1000:1);
    grilleXc(svg,Math.floor(x0),Math.ceil(x1),X,H,gB);
    const gid='grad'+(++gradN);degrade(svg,gid,'#2A4BD7');
    let d='';pts.forEach((p,i)=>{d+=(i?'L':'M')+X(p.x).toFixed(1)+' '+Y(p.v).toFixed(1);});
    if(y0<=0&&mn>=0){
      const aire=d+'L'+X(x1).toFixed(1)+' '+Y(y0).toFixed(1)+'L'+X(x0).toFixed(1)+' '+Y(y0).toFixed(1)+'Z';
      svg.appendChild(el('path',{d:aire,fill:'url(#'+gid+')',stroke:'none'}));
    }
    svg.appendChild(el('path',{d,fill:'none',stroke:'var(--accent)','stroke-width':2.6,'stroke-linejoin':'round','stroke-linecap':'round'}));
    const der=pts[pts.length-1];
    svg.appendChild(el('circle',{cx:X(der.x),cy:Y(der.v),r:4.2,fill:'var(--accent)'}));
    etiquetteFin(svg,X(der.x),Y(der.v),fmtU(der.v,ctx.u).court,'var(--accent)');
    pinL=el('line',{y1:gT,y2:H-gB,stroke:'var(--accent)','stroke-width':1.4,opacity:.45,visibility:'hidden'});svg.appendChild(pinL);
    pinC=el('circle',{r:4.2,fill:'var(--accent)',stroke:'#fff','stroke-width':1.6,visibility:'hidden'});svg.appendChild(pinC);
    const regle=el('line',{y1:gT,y2:H-gB,stroke:'#B9C2D4','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'});svg.appendChild(regle);
    const zone=el('rect',{x:gL,y:gT,width:W-gL-gR,height:H-gT-gB,fill:'transparent'});
    const idxDe=e=>{
      const r=svg.getBoundingClientRect();
      const px=(e.touches&&e.touches.length)?e.touches[0].clientX:e.clientX;
      const xc=x0+((px-r.left)*(W/r.width)-gL)*(x1-x0)/(W-gL-gR);
      let best=0,dm=Infinity;
      for(let i=0;i<pts.length;i++){const dd=Math.abs(pts[i].x-xc);if(dd<dm){dm=dd;best=i;}}
      return best;
    };
    const montrer=i=>{
      const p=pts[i],x=X(p.x);
      regle.setAttribute('x1',x);regle.setAttribute('x2',x);regle.setAttribute('visibility','visible');
      const f=fmtU(p.v,ctx.u);
      tip.innerHTML='<div class="t">'+ech(libPeriode(p.t))+'</div><div class="r"><span class="d" style="background:var(--accent)"></span><b>'+ech(f.court)+'</b>'+(f.exact?' ('+ech(f.exact)+')':'')+'</div>';
      tip.hidden=false;
      const rb=box.getBoundingClientRect();
      let pxx=x/W*rb.width;const w=tip.offsetWidth;
      pxx=Math.max(w/2+4,Math.min(rb.width-w/2-4,pxx));
      tip.style.left=pxx+'px';
    };
    zone.addEventListener('mousemove',e=>montrer(idxDe(e)));
    zone.addEventListener('touchstart',e=>montrer(idxDe(e)),{passive:true});
    zone.addEventListener('touchmove',e=>montrer(idxDe(e)),{passive:true});
    zone.addEventListener('mouseleave',()=>{regle.setAttribute('visibility','hidden');tip.hidden=true;});
    svg.appendChild(zone);
    libelleAxes();
    majPin();
  }
  return {slider:slider,bloc:bloc,maj(nouv,c){pts=nouv||[];ctx=c||{};slider.max=Math.max(0,pts.length-1);slider.value=slider.max;meta.textContent=ctx.meta||'';dessiner();}};
}

/* ---------- petits constructeurs ---------- */

/* Choisir une grandeur doit se faire d'un geste : des boutons, pas un menu
   deroulant qui cache les autres choix. */
function boutons(parent,titre,valeurs,libFn,courant,onChoix){
  const bar=document.createElement('div');bar.className='choix';
  const t=document.createElement('span');t.textContent=titre;bar.appendChild(t);
  const faits=[];
  valeurs.forEach(function(v){
    const b=document.createElement('button');b.type='button';b.textContent=libFn?libFn(v):v;
    if(v===courant)b.className='on';
    b.addEventListener('click',function(){
      /* On bascule la seule classe d'etat : ecraser className ferait perdre
         les classes de style posees ailleurs. */
      faits.forEach(x=>x.classList?x.classList.remove('on'):(x.className=''));
      if(b.classList)b.classList.add('on');else b.className='on';
      onChoix(v);
    });
    faits.push(b);bar.appendChild(b);
  });
  parent.appendChild(bar);return bar;
}
function selecteur(parent,labelTxt,values,labFn,val){
  const lab=document.createElement('label');
  lab.appendChild(document.createTextNode(labelTxt));
  const sel=document.createElement('select');
  const tous=values.map(v=>({v:v,l:labFn?labFn(v):String(v)}));
  function remplir(liste){
    const cur=sel.value;sel.innerHTML='';
    for(const x of liste){const o=document.createElement('option');o.value=x.v;o.textContent=x.l;sel.appendChild(o);}
    if(liste.some(x=>String(x.v)===cur))sel.value=cur;
  }
  remplir(tous);
  if(val!=null)sel.value=val;
  /* Au-dela de 150 choix, un menu ne se parcourt plus : on le precede d'un
     champ de recherche qui le filtre, sans rien retirer au fichier. */
  if(tous.length>150){
    const q=document.createElement('input');q.type='search';q.className='chercheSel';
    q.style.cssText='font:500 13px "Public Sans",sans-serif;padding:8px 12px;border:1px solid var(--ligne);border-radius:9px;background:#fff;color:var(--encre);min-width:260px;max-width:420px;text-transform:none;letter-spacing:0;margin-bottom:6px';
    q.placeholder='Chercher parmi '+nf0.format(tous.length)+' choix';
    q.addEventListener('input',function(){
      const m=q.value.trim().toLowerCase();
      const liste=m?tous.filter(x=>x.l.toLowerCase().indexOf(m)>=0||String(x.v).toLowerCase().indexOf(m)>=0):tous;
      remplir(liste);
      if(liste.length&&String(liste[0].v)!==sel.value&&!liste.some(x=>String(x.v)===sel.value)){sel.value=liste[0].v;sel.dispatchEvent(new Event('change'));}
    });
    lab.appendChild(q);
  }
  lab.appendChild(sel);parent.appendChild(lab);
  return sel;
}
/* Meme panneau, mais referme : pour les tableaux de reference qu'on consulte
   ponctuellement sans vouloir les voir defiler a chaque visite. */
function panneauRepliable(zone,titre,quoi,ouvert){
  const sec=document.createElement('details');sec.className='panneau explic';
  if(ouvert)sec.open=true;
  sec.innerHTML='<summary><span class="lib">'+ech(titre)+'</span></summary>'+
    (quoi?'<p class="chapeau">'+ech(quoi)+'</p>':'')+'<div class="corps"></div>';
  zone.appendChild(sec);
  return {sec:sec,corps:sec.querySelector('.corps')};
}
function panneauShell(zone,titre,quoi){
  const sec=document.createElement('section');sec.className='panneau';
  sec.innerHTML='<div class="pan-tete"><div><h2>'+ech(titre)+'</h2><p>'+ech(quoi||'')+'</p></div></div><div class="corps"></div>';
  zone.appendChild(sec);
  return {sec,corps:sec.querySelector('.corps')};
}

/* ---------- panneaux generiques ---------- */
function pCartes(zone,cfg,D){
  const wrap=document.createElement('section');wrap.className='stats';zone.appendChild(wrap);
  const out=[];
  for(const pref of cfg.prefs){
    const F=D[pref.fichier];
    if(!F||F.serie.type!=='serie')continue;
    const r=carteValeur(F.serie,D.axeFor(pref.fichier),(pref.motif||'').toLowerCase(),pref.code);
    if(!r)continue;
    const f=fmtU(r.v,r.u);
    let ch='';
    if(r.prevV!=null&&r.v!=null&&r.prevV!==0){
      const pct=/pct|%/.test(String(r.u||'').toLowerCase());
      const dtxt=pct
        ?(((r.v-r.prevV)>=0?'+':'−')+nf2.format(Math.abs(r.v-r.prevV))+' pt vs '+libPeriode(r.prevT))
        :(fmtPct((r.v/r.prevV-1)*100)+' vs '+libPeriode(r.prevT));
      /* Vert pour une hausse, rouge pour une baisse : c'est le SENS de la
         variation, pas un jugement - une inflation qui monte s'affiche en vert. */
      const sens=(r.v-r.prevV)>0?' vert':((r.v-r.prevV)<0?' rouge':'');
      ch='<span class="chip'+sens+'">'+ech(dtxt)+'</span>';
    }
    const et=r.gMatched&&pref.et?pref.et:pretty(r.g);
    const qd=[pretty(r.g),libPeriode(r.t),r.codeNote,(f.exact||'')].filter(Boolean).join(' · ');
    out.push('<div class="stat"><div class="et">'+ech(et)+'</div>'+
      '<div class="rang"><span class="va">'+ech(f.court)+'</span>'+ch+'</div>'+
      '<div class="qd">'+ech(qd)+'</div></div>');
  }
  wrap.innerHTML=out.join('')||'<p class="note">Aucune carte constructible sur ces fichiers.</p>';
}
function pClassement(zone,cfg,D){
  const sh=panneauShell(zone,cfg.titre,cfg.quoi);
  const F=D[cfg.fichier];
  /* Le champ classe : code par defaut, code2 quand le fichier croise deux
     nomenclatures et qu'on veut classer la seconde - les pays d'une famille. */
  const rang=cfg.rang||'code';
  if(!F||F.serie.type!=='serie'||F.serie.facettes.indexOf(rang)<0){
    sh.corps.innerHTML='<p class="note">Ce fichier ne porte pas d’axe « code » à classer.</p>';return;
  }
  const s=F.serie,axe=D.axeFor(cfg.fichier);
  const choix=defautChoix(s,axe,(cfg.prefMotif||'').toLowerCase());Object.assign(choix,cfg.defaut||{});delete choix[rang];
  const filt=document.createElement('div');filt.className='filtres';sh.corps.appendChild(filt);
  for(const f of s.facettes){
    if(f===rang)continue;
    /* Le niveau d'un code qu'on choisit par boutons (France ou Union) suit ce
       code : pas de boutons pour lui, pas de filtre. Le niveau du code classe,
       lui, reste au choix (departements ou regions). */
    const nv=/^niveau(\d*)$/.exec(f);
    if(nv&&'code'+nv[1]!==rang&&s.facettes.indexOf('code'+nv[1])>=0){choix[f]=null;continue;}
    /* Des boutons tant qu'ils restent lisibles : on voit tous les choix d'un
       coup, un menu deroulant les cache. */
    if(s.vals[f].length<=20){
      boutons(sh.corps,libChamp(s,f),s.vals[f],v=>libFacette(s,axe,f,v),choix[f],v=>{choix[f]=v;majPeriodes();});
      continue;
    }
    const sel=selecteur(filt,libChamp(s,f),s.vals[f],v=>libFacette(s,axe,f,v),choix[f]);
    sel.addEventListener('change',()=>{choix[f]=sel.value;majPeriodes();});
  }
  const bas=document.createElement('div');
  bas.innerHTML='<div class="explore"><label>Choisir une période</label><input type="range" min="0" max="0" value="0" step="1"><span class="exp-an"></span></div><div class="cls"></div><p class="clsTot"></p><p class="metaC"></p>';
  sh.corps.appendChild(bas);
  const slider=bas.querySelector('input'),expAn=bas.querySelector('.exp-an'),cls=bas.querySelector('.cls'),totEl=bas.querySelector('.clsTot'),meta=bas.querySelector('.metaC');
  let periodes=[];
  function majBarres(){
    if(!periodes.length){cls.innerHTML='<p class="note">Aucune période ne porte de valeur pour cette sélection.</p>';totEl.textContent='';expAn.textContent='';meta.textContent='';return;}
    const per=periodes[+slider.value];expAn.textContent=libPeriodeMaj(per.t);
    const rows=filtrer(s,choix).filter(o=>o.t===per.t&&o.v!=null&&(!cfg.valeurs||cfg.valeurs.indexOf(o.c[rang])>=0));
    const items=[],tots=[];
    for(const o of rows){
      /* On peut classer des postes (codes) ou des grandeurs : les grandeurs se
         nomment par la page ou se lisent en mots, jamais sous leur code. */
      const libCfg=cfg.libelles&&cfg.libelles[o.c[rang]];
      const lib=libCfg||(/^code\d*$/.test(rang)?libCode(s,axe,o.c[rang],rang):pretty(o.c[rang]));
      (estTotal(o.c[rang],lib)?tots:items).push({code:o.c[rang],lib,v:o.v,u:o.c.unite||'',cfg:!!libCfg});
    }
    items.sort((a,b)=>b.v-a.v);
    /* La part se prend sur l'ensemble publie quand il existe - le monde pour
       des pays -, sinon sur la somme des lignes affichees ; la phrase sous le
       classement dit laquelle. */
    const surEnsemble=tots.length>0&&tots[0].v;
    const somme=surEnsemble?tots[0].v:items.reduce((a,b)=>a+b.v,0);
    const vmax=items.length?Math.max.apply(null,items.map(i=>Math.abs(i.v))):1;
    const cap=40,aff=items.slice(0,cap);
    /* Une part n'a de sens que pour des montants qui s'additionnent : sur des
       taux ou des indices, la somme des lignes ne mesure rien. */
    const sansPart=cfg.sansPart||items.some(it=>/pct|%|indice|ratio/i.test(String(it.u)));
    cls.innerHTML=aff.map(function(it,i){
      const f=fmtU(it.v,it.u);
      const part=(somme&&!sansPart)?nf1.format(it.v/somme*100)+' %':'—';
      /* Sans libelle, un code compose - Chine_850760 - s'ecrit en mots et ne
         se repete pas a cote de lui-meme. */
      const sansLib=it.cfg||String(it.lib)===String(it.code)||!/^code\d*$/.test(rang);
      return '<div class="clsRow"><span class="rg">'+(i+1)+'</span>'+
        '<span class="lb">'+ech(sansLib?String(it.lib).replace(/_/g,' '):it.lib)+(sansLib?'':'<span class="cd">'+ech(it.code)+'</span>')+'</span>'+
        '<span class="barre"><i style="width:'+Math.max(1,Math.abs(it.v)/(vmax||1)*100).toFixed(1)+'%"></i></span>'+
        '<span class="vl">'+ech(f.court)+'</span>'+
        '<span class="pt">'+part+'</span></div>';
    }).join('');
    totEl.textContent=tots.length?('Ensemble ('+tots.map(t=>t.lib).join(', ')+') : '+fmtU(tots[0].v,tots[0].u).court):'';
    let m=sansPart?'Pas de part : ces valeurs ne s’additionnent pas.':(surEnsemble?('La part rapporte chaque ligne à l’ensemble publié ('+tots[0].lib+').'):'La part rapporte chaque ligne à la somme des lignes affichées.');
    if(items.length>cap)m=(items.length-cap)+' lignes supplémentaires non affichées. '+m;
    meta.textContent=m;
  }
  function majPeriodes(){
    const rows=filtrer(s,choix);
    const set={},ps=[];
    for(const o of rows){
      if(o.v==null||isNaN(o.x))continue;
      if(!set[o.t]){set[o.t]=1;ps.push({t:o.t,x:o.x});}
    }
    ps.sort((a,b)=>a.x-b.x);
    periodes=ps;slider.max=Math.max(0,ps.length-1);slider.value=slider.max;
    majBarres();
  }
  slider.addEventListener('input',majBarres);
  majPeriodes();
}
function pExplorer(zone,cfg,D){
  const F=D[cfg.fichier];
  /* Une courbe demande au moins trois dates. Sur un fichier qui n'en porte
     qu'une ou deux - un recensement, une enquete d'une annee - on classe les
     postes a la date choisie au lieu d'afficher un graphique vide. */
  if(F&&F.serie.type==='serie'){
    const nPer=new Set(F.serie.obs.map(o=>o.t)).size;
    /* On classe la nomenclature la plus fournie du fichier - les 38 secteurs
       plutot que les 4 tranches d'effectif -, les autres restent des choix. */
    const codes=F.serie.facettes.filter(f=>/^code\d*$/.test(f)).sort((a,b)=>F.serie.vals[b].length-F.serie.vals[a].length);
    if(nPer<=2&&codes.length)return pClassement(zone,Object.assign({},cfg,{rang:cfg.rang||codes[0]}),D);
  }
  const sh=panneauShell(zone,cfg.titre,cfg.quoi);
  if(!F||F.serie.type!=='serie'){
    sh.corps.innerHTML='<p class="note">Ce fichier ne se lit pas comme une série — voir Sources et contrôles.</p>';return;
  }
  const s=F.serie,axe=D.axeFor(cfg.fichier);
  const choix=defautChoix(s,axe,(cfg.prefMotif||'').toLowerCase());
  Object.assign(choix,cfg.defaut||{});
  const filt=document.createElement('div');filt.className='filtres';sh.corps.appendChild(filt);
  const cc=composantCourbe(sh.corps);
  /* Une serie de deux siecles ecrase les vingt dernieres annees. On ouvre donc
     sur la plage utile, en laissant le choix de tout voir. */
  let depuis=cfg.debut||null;
  /* Sens de lecture : un taux se lit dans les deux sens, et l'inverse est une
     simple division - calculee ici, jamais gravee au depot. */
  let inverse=false;
  let grain='an';
  function majTout(){
    const rows=filtrer(s,choix);
    const st=serieTemps(rows);
    if(estInfraAnnuel(st.pts))st.pts=(grain==='an')?parAn(st.pts):derniereAnnee(st.pts);
    if(cfg.inverse&&inverse)st.pts=st.pts.filter(p=>p.v!==0).map(p=>({t:p.t,x:p.x,v:1/p.v}));
    if(depuis)st.pts=st.pts.filter(p=>p.x>=depuis);
    let u=uniteDe(rows);
    if(cfg.inverse&&inverse)u=cfg.inverse.unite||"";
    const bits=[];
    if(choix.grandeur)bits.push(pretty(choix.grandeur));
    if(choix.code!=null)bits.push(libCode(s,axe,choix.code));
    if(choix.vue&&s.vals.vue&&s.vals.vue.length>1)bits.push((typeof VUES!=='undefined'&&VUES[choix.vue])||choix.vue);
    const notes=[];
    if(st.ecartes)notes.push(st.ecartes+' point(s) écarté(s) : période illisible ou valeur vide.');
    if(cfg.inverse&&inverse)notes.push('Un divisé par le taux publié.');
    if(grain==='an')notes.push('Vue annuelle : dernier point connu de chaque année, sans moyenne.');
    cc.maj(st.pts,{u,lib:bits.join(' · '),uniteY:(cfg.inverse&&inverse)?(cfg.inverse.uniteY||''):null,meta:notes.join(' ')});
  }
  for(const f of s.facettes){
    if(s.vals[f].length<=20){
      /* Une rangee de boutons par choix, chacune nommee : deux rangees « Afficher »
         ne disaient pas laquelle choisit la mesure et laquelle la vue. */
      const bar=boutons(sh.corps,cfg.libelleChoix||(f==='grandeur'?'Afficher':libChamp(s,f)),s.vals[f],v=>libFacette(s,axe,f,v),choix[f],v=>{choix[f]=v;majTout();});
      if(cc.bloc&&cc.bloc.parentNode)cc.bloc.parentNode.insertBefore(bar,cc.bloc);
      continue;
    }
    const sel=selecteur(filt,libChamp(s,f),s.vals[f],v=>libFacette(s,axe,f,v),choix[f]);
    sel.addEventListener('change',()=>{choix[f]=sel.value;majTout();});
  }
  if(cfg.granularite&&estInfraAnnuel(serieTemps(filtrer(s,choix)).pts)){
    const g=[['Par an',('an')],['Par mois, dernière année','mois']];
    const barG=boutons(sh.corps,'Détail',g.map(x=>x[1]),v=>g.find(x=>x[1]===v)[0],'an',
      v=>{grain=v;majTout();});
    if(cc.bloc&&cc.bloc.parentNode)cc.bloc.parentNode.insertBefore(barG,cc.bloc);
  }
  if(cfg.inverse){
    const o=[[cfg.inverse.libDirect||'Sens direct',false],[cfg.inverse.libInverse||'Sens inverse',true]];
    const bar=boutons(sh.corps,'Sens de lecture',o.map(x=>x[1]),v=>o.find(x=>x[1]===v)[0],false,
      v=>{inverse=v;majTout();});
    if(cc.bloc&&cc.bloc.parentNode)cc.bloc.parentNode.insertBefore(bar,cc.bloc);
  }
  majTout();
}

/* ---------- gabarit, sources, reserves, heures ---------- */
function gabarit(config){
  document.title='Économie française — '+config.titre;
  const estIci=n=>n[0]===config.id||(n[3]||[]).some(s=>s[0]===config.id);
  const ong=NAV.map(function(n){
    if(n[2])return '<a '+(estIci(n)?'class="actif" ':'')+'href="'+n[2]+'">'+ech(n[1])+'</a>';
    return '<span title="à venir">'+ech(n[1])+'</span>';
  }).join('');
  const mod=NAV.find(estIci);
  const sections=(mod&&mod[3])?'<nav class="sections" aria-label="Sections">'+mod[3].map(s=>'<a '+(s[0]===config.id?'class="actif" ':'')+'href="'+s[2]+'">'+ech(s[1])+'</a>').join('')+'</nav>':'';
  document.body.innerHTML=
  '<div id="auth" class="plein" hidden><form id="formAuth" class="carteAuth">'+
    '<p class="eyebrow">SUIVI ECO</p><h1>Économie française</h1>'+
    '<p class="expli">Cette page lit le dépôt privé depuis ce navigateur ; la clé ne sert qu’à appeler GitHub. Colle une clé d’accès GitHub qui peut lire DEPOT-AGENT-ECO.</p>'+
    '<label for="cle">Clé d’accès GitHub</label>'+
    '<div class="rangCle"><input id="cle" type="password" autocomplete="off" spellcheck="false"><button type="button" id="voirCle" class="lienbtn">afficher</button></div>'+
    '<label class="case"><input type="checkbox" id="garder" checked> Garder la clé dans ce navigateur</label>'+
    '<button type="submit" id="btnLire" class="btnPlein">Lire le dépôt</button>'+
    '<p id="erreurAuth" class="erreur" hidden></p></form></div>'+
  '<div id="app" hidden>'+
    '<header class="haut"><div class="haut-in">'+
      '<a class="marque" href="index.html"><span class="pastille"></span>Économie française</a>'+
      '<nav class="onglets" aria-label="Rubriques">'+ong+'</nav>'+

    '</div></header>'+
    '<div class="cadre">'+
      '<section class="hero">'+
      sections+'<h1>'+ech(config.titre)+'</h1><p class="sous">'+ech(config.sous||'')+'</p>'+
      '<p class="heures" id="heures"></p></section>'+
      '<div id="zone"></div>'+
      '<section class="panneau"><div class="pan-tete"><div><h2>Sources et contrôles</h2>'+
      '<p>Chaque fichier lu par la page, avec son en-tête complet : source, millésime, méthode et contrôle chiffré.</p></div></div>'+
      '<div id="srcList"></div></section>'+
      '<footer><details class="reserves" open><summary>Réserves sur les données</summary><ul id="listeReserves"></ul></details>'+
      '<p class="petit mono" id="piedInfos"></p>'+
      '<p class="petit"><button class="lienbtn" id="btnCle">Changer de clé</button></p></footer>'+
    '</div></div>';
}
function rendreSources(config,D){
  const cles=Object.keys(config.fichiers);
  $('srcList').innerHTML=cles.map(function(k){
    const F=D[k];
    const md=/\.md$/i.test(config.fichiers[k]);
    const tete=(F&&F.txt&&!md)?entete(F.txt):(md?'Document du dépôt, affiché en entier dans la page.':'');
    return '<details class="src"><summary>'+ech(config.fichiers[k])+'</summary><pre>'+ech(tete||'(pas d’en-tête dans ce fichier)')+'</pre></details>';
  }).join('');
}
function rendreReserves(config){
  const base=[
    'Les totaux, parts et écarts affichés sont des sommes et rapports simples entre valeurs des fichiers, toujours étiquetés ; rien d’autre n’est recalculé.',
    'Quand une grandeur attendue manque à l’appel, la carte affiche la première grandeur du fichier, sous son vrai nom, plutôt que d’inventer.',
    'Les en-têtes complets des fichiers — sources, millésimes, contrôles — sont dans le panneau « Sources et contrôles ».'
  ].concat(config.reserves||[]);
  $('listeReserves').innerHTML=base.map(n=>'<li>'+ech(n)+'</li>').join('');
  $('piedInfos').textContent='Lecture directe du dépôt privé GuillaumePoignet/DEPOT-AGENT-ECO · '+Object.keys(config.fichiers).length+' fichiers · chaque chiffre garde sa source, sa date et son millésime';
}
function majHeures(){
  const g=heureGravure?(dfPlein.format(heureGravure)+' à '+fHM(heureGravure)):'date inconnue';
  const vieux=heureGravure?((Date.now()-heureGravure.getTime())>7*864e5):false;
  let t='<span class="pt'+(vieux?' vieux':'')+'"></span>Données gravées le <b>'+ech(g)+'</b>';
  if(heureLecture)t+=' · relues à '+fHM(heureLecture);
  if(echecLecture)t+=' · dernière relecture en échec';
  $('heures').innerHTML=t;
}

/* ---------- sommaire ----------
   Une page de quinze panneaux ne se lit pas sans plan : la liste des titres,
   en tete, mene a chacun d'un clic (audit du 14/12/2026). */
function sommaire(zone){
  const pans=[...zone.children].filter(e=>e.classList&&e.classList.contains('panneau'));
  const items=pans.map(function(p,i){
    const t=p.querySelector('h2,summary .lib');
    if(!t||!t.textContent.trim())return null;
    p.id=p.id||('panneau-'+(i+1));
    return '<li><a href="#'+p.id+'">'+ech(t.textContent.trim())+'</a></li>';
  }).filter(Boolean);
  if(items.length<6)return;
  const nav=document.createElement('details');nav.className='sommaire';
  nav.innerHTML='<summary>Sommaire de la page : '+items.length+' panneaux</summary><ol>'+items.join('')+'</ol>';
  zone.insertBefore(nav,zone.firstChild);
}
/* ---------- demarrage ---------- */
function pageRubrique(config){
  gabarit(config);
  const D={};
  D.axeFor=function(cle){
    const a=config.axes&&config.axes[cle];
    if(!a)return null;
    /* Une liste de fichiers de codes se fusionne : le premier qui nomme un code l'emporte. */
    const carte=function(n){
      if(typeof n==='string')return D[n]?D[n].axeMap:null;
      const m={};n.forEach(function(k){const x=D[k]&&D[k].axeMap;if(x)for(const c in x){if(!(c in m))m[c]=x[c];}});
      return m;
    };
    if(typeof a==='string'||Array.isArray(a))return carte(a);
    const jeu={};for(const champ in a){const x=carte(a[champ]);if(x)jeu[champ]=x;}
    return jeu;
  };
  async function charger(){
    const cles=Object.keys(config.fichiers);
    const txts=await Promise.all(cles.map(k=>ghTexte(config.fichiers[k])));
    cles.forEach(function(k,i){
      const p=parseLong(txts[i]);
      D[k]={chemin:config.fichiers[k],txt:txts[i],serie:p,axeMap:p.type==='table'?axeDe(p):null};
    });
    try{
      const cm=await ghApi('commits?path=ECO/series&per_page=1&sha=main');
      heureGravure=(cm&&cm[0])?new Date(cm[0].commit.committer.date):null;
    }catch(err){heureGravure=null;}
    heureLecture=new Date();echecLecture=false;
  }
  /* Les fichiers qu'un panneau lit : les cles « fichier » de sa configuration (et
     celles du panneau de partage de la valeur : comptes, capital, emploi). */
  function fichiersDe(cfg,acc){
    acc=acc||[];
    if(Array.isArray(cfg)){cfg.forEach(x=>fichiersDe(x,acc));return acc;}
    if(cfg&&typeof cfg==='object')for(const k in cfg){
      const v=cfg[k];
      if(/^(fichier|comptes|capital|emploi)$/.test(k)&&typeof v==='string'&&D[v]&&/\.csv$/.test(D[v].chemin)&&acc.indexOf(v)<0)acc.push(v);
      else if(v&&typeof v==='object')fichiersDe(v,acc);
    }
    return acc;
  }
  function brancherTelechargement(sec,cfg){
    const cles=fichiersDe(cfg);
    if(!cles.length)return;
    sec._sources=[];
    cles.forEach(function(k){
      const F=D[k],nom=String(F.chemin).split('/').pop();
      sec._sources.push('# Fichier : '+F.chemin);
      lignesSource(F.txt).forEach(l=>sec._sources.push(champTableur(l)));
      lienTelecharger(sec,'fichier source '+nom.replace(/\.csv$/,''),'Le fichier complet du dépôt, avec son en-tête : source, millésime, contrôles',function(){
        const L=String(F.txt).replace(/^\ufeff/,'').split(/\r?\n/);
        let iV=-1,vu=false;
        const out=L.map(function(l){
          if(!l||l.startsWith('#'))return l;
          const c=l.split(';');
          if(!vu){vu=true;iV=c.indexOf('valeur');return l;}
          if(iV>=0&&c[iV]!==undefined&&/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(c[iV]))c[iV]=c[iV].replace('.',',');
          return c.join(';');
        });
        telechargerTexte(nom,out.join('\n'));
      });
    });
  }
  /* Un panneau replie (cfg.replie, 20/12/2026) : son titre reste visible, son
     contenu s'ouvre au clic. Pour les donnees detaillees qui fondent une synthese. */
  function replier(sec){
    if(!sec||sec.tagName==='DETAILS')return;
    const d=document.createElement('details');d.className=sec.className+' explic replie';
    const s=document.createElement('summary');s.innerHTML='<span class="lib">'+ech(titrePanneau(sec))+'</span>';d.appendChild(s);
    const h=sec.querySelector(':scope > .pan-tete h2');if(h)h.remove();
    while(sec.firstChild)d.appendChild(sec.firstChild);
    d._sources=sec._sources;sec.replaceWith(d);
  }
  function rendre(){
    const zone=$('zone');zone.innerHTML='';
    for(const p of config.panneaux){
      const avant=zone.children.length;
      if(p.type==='cartes')pCartes(zone,p,D);
      else if(p.type==='classement')pClassement(zone,p,D);
      else if(p.type==='explorer')pExplorer(zone,p,D);
      else if(p.type==='carte'&&typeof pCarte==='function')pCarte(zone,p,D);
      else if(p.type==='tableau'&&typeof pTable==='function')pTable(zone,p,D);
      else if(p.type==='document'&&typeof pDoc==='function')pDoc(zone,p,D);
      else if(p.type==='ratio'&&typeof pRatio==='function')pRatio(zone,p,D);
      else if(p.type==='texte')pTexte(zone,p,D);
      else if(p.type==='colonne')pColonne(zone,p,D);
      else if(p.type==='multi')pMulti(zone,p,D);
      else if(p.type==='partage'&&typeof pPartage==='function')pPartage(zone,p,D);
      else if(p.type==='dependances'&&typeof pDependances==='function')pDependances(zone,p,D);
      else if(p.type==='ficheFamille'&&typeof pFicheFamille==='function')pFicheFamille(zone,p,D);
      if(p.type!=='texte')for(let i=avant;i<zone.children.length;i++)brancherTelechargement(zone.children[i],p);
      if(p.replie)for(let i=avant;i<zone.children.length;i++)replier(zone.children[i]);
    }
    sommaire(zone);
    rendreSources(config,D);
    rendreReserves(config);
    majHeures();
  }
  async function demarrer(){
    $('auth').hidden=true;$('app').hidden=true;
    try{
      await charger();
      rendre();
      $('app').hidden=false;
      if(!mnt)mnt=setInterval(rafraichir,1800000);
    }catch(e){
      $('app').hidden=true;$('auth').hidden=false;
      const err=$('erreurAuth');err.hidden=false;
      if(e.message==='AUTH')err.textContent='Clé refusée par GitHub. Vérifie qu’elle peut lire le dépôt privé DEPOT-AGENT-ECO.';
      else if(String(e.message).indexOf('ABSENT:')===0)err.textContent='Fichier introuvable au dépôt : '+e.message.slice(7);
      else err.textContent='Lecture impossible : '+e.message;
    }
  }
  async function rafraichir(){
    try{await charger();rendre();}
    catch(e){echecLecture=true;majHeures();}
  }
  $('voirCle').addEventListener('click',function(){
    const c=$('cle'),p=c.type==='password';
    c.type=p?'text':'password';$('voirCle').textContent=p?'masquer':'afficher';
  });
  $('formAuth').addEventListener('submit',async function(e){
    e.preventDefault();
    const brut=$('cle').value.trim();
    const v=nettoyerCle(brut);
    if(!v)return;
    const err=$('erreurAuth');
    if(v!==brut){
      err.hidden=false;
      err.textContent='La clé collée contenait '+(brut.length-v.length)+' caractère(s) invisible(s), retiré(s) automatiquement. Si la lecture échoue, recopie la clé depuis GitHub sans passer par un traitement de texte.';
    }
    ($('garder').checked?localStorage:sessionStorage).setItem('se_cle',v);
    const b=$('btnLire');b.disabled=true;b.textContent='Lecture du dépôt en cours';
    await demarrer();
    b.disabled=false;b.textContent='Lire le dépôt';
  });
  $('btnCle').addEventListener('click',function(){
    localStorage.removeItem('se_cle');sessionStorage.removeItem('se_cle');
    $('app').hidden=true;$('auth').hidden=false;$('cle').value='';$('erreurAuth').hidden=true;
  });
  if(cleActuelle())demarrer();
  else $('auth').hidden=false;
}

/* Un panneau qui n'affiche aucune donnee : il explique. Une page de chiffres
   sans definitions se lit mal, et les definitions valent d'etre ecrites une
   fois pour toutes plutot que devinees. */

/* Granularite d'une serie infra-annuelle. On ne fabrique AUCUNE moyenne :
   « par an » retient le dernier point connu de chaque annee, « par mois »
   montre le detail de la derniere annee. Une moyenne serait un calcul, et il
   faudrait alors dire lequel. */
function estInfraAnnuel(pts){return pts.some(p=>/-(M\d{2}|T[1-4]|\d{2})$/.test(String(p.t)));}
function parAn(pts){
  const der={};
  for(const p of pts){const a=String(p.t).slice(0,4);if(!der[a]||p.x>der[a].x)der[a]=p;}
  return Object.keys(der).sort().map(a=>({t:a,x:Math.floor(der[a].x),v:der[a].v,tSource:der[a].t}));
}
function derniereAnnee(pts){
  if(!pts.length)return pts;
  const a=String(pts[pts.length-1].t).slice(0,4);
  return pts.filter(p=>String(p.t).slice(0,4)===a);
}
function pTexte(zone,cfg,D){
  const sec=document.createElement('details');sec.className='panneau explic';
  if(cfg.ouvert)sec.open=true;
  let h='<summary><span class="lib">'+ech(cfg.titre)+'</span></summary>';
  if(cfg.chapeau)h+='<p class="chapeau">'+ech(cfg.chapeau)+'</p>';
  if(cfg.definitions&&cfg.definitions.length){
    /* Chaque definition est un bloc entier dans une grille : avec des colonnes
       CSS, le titre d'une definition se retrouvait separe de son texte. */
    h+='<div class="defs">';
    for(const d of cfg.definitions)
      h+='<div class="def"><h3>'+ech(d[0])+'</h3><p>'+ech(d[1])+'</p></div>';
    h+='</div>';
  }
  if(cfg.paragraphes){
    h+='<div class="paras">';
    for(const p of cfg.paragraphes)h+='<p>'+ech(p)+'</p>';
    h+='</div>';
  }
  sec.innerHTML=h;zone.appendChild(sec);
}


/* Certains fichiers du socle sont larges - une colonne par grandeur - au lieu
   du format long : le PIB en est un. Ce panneau trace la colonne choisie. */
function pColonne(zone,cfg,D){
  const sh=panneauShell(zone,cfg.titre,cfg.quoi);
  const F=D[cfg.fichier];
  if(!F){sh.corps.innerHTML='<p class="note">Fichier absent.</p>';return;}
  const c=corps(F.txt),h=c.head;
  let iT=h.indexOf('annee');if(iT<0)iT=h.indexOf('periode');
  if(iT<0){sh.corps.innerHTML='<p class="note">Ce fichier ne porte pas de colonne de temps.</p>';return;}
  const cols=(cfg.colonnes||[]).filter(x=>h.indexOf(x.col)>=0);
  if(!cols.length){sh.corps.innerHTML='<p class="note">Aucune des colonnes demandées n’existe dans ce fichier.</p>';return;}
  const filt=document.createElement('div');filt.className='filtres';sh.corps.appendChild(filt);
  const cc=composantCourbe(sh.corps);
  let choix=0,depuis=cfg.debut||null;
  function maj(){
    const d=cols[choix],i=h.indexOf(d.col);
    let pts=[];
    for(const r of c.rows){
      const v=num(r[i]),x=periodeX(r[iT]);
      if(v!=null&&!isNaN(x))pts.push({t:r[iT],x:x,v:v});
    }
    pts.sort((a,b)=>a.x-b.x);
    if(depuis)pts=pts.filter(p=>p.x>=depuis);
    cc.maj(pts,{u:d.unite||'',lib:d.lib,uniteY:d.uniteY||d.unite||'',meta:d.note||''});
  }
  const barG=boutons(sh.corps,cfg.libelleChoix||'Afficher',cols.map((x,i)=>i),i=>cols[i].lib,0,i=>{choix=+i;maj();});
  if(cc.bloc&&cc.bloc.parentNode)cc.bloc.parentNode.insertBefore(barG,cc.bloc);
  maj();
}

/* Plusieurs series sur un meme graphe : indispensable quand les courbes n'ont
   de sens que compare?es - les trois taux directeurs, par exemple. */
const COULEURS=['#26346B','#0F6B72','#A8231B','#5B3FA8','#C7891B','#5A6076'];
function pMulti(zone,cfg,D){
  const sh=panneauShell(zone,cfg.titre,cfg.quoi);
  const F=D[cfg.fichier];
  if(!F||F.serie.type!=='serie'){sh.corps.innerHTML='<p class="note">Ce fichier ne se lit pas comme une série.</p>';return;}
  const s=F.serie,axe=D.axeFor(cfg.fichier),champ=cfg.champ||'grandeur';
  const valeurs=(cfg.valeurs||s.vals[champ]||[]).slice(0,6);
  if(!valeurs.length){sh.corps.innerHTML='<p class="note">Rien à superposer sur ce fichier.</p>';return;}
  const fixe={};
  for(const f of s.facettes){
    if(f===champ)continue;
    /* Le niveau d'un code (NAT, ZONE...) suit le code : quand ce code est la
       facette superposee ou qu'il est fixe par la page, figer aussi son niveau
       retirerait les lignes d'un autre niveau - l'Union a cote de la France. */
    const nv=/^niveau(\d*)$/.exec(f);
    if(nv&&!(cfg.fixe&&cfg.fixe[f]!==undefined)&&(champ==='code'+nv[1]||(cfg.fixe&&cfg.fixe['code'+nv[1]]!==undefined)))continue;
    if(cfg.fixe&&cfg.fixe[f]!==undefined)fixe[f]=cfg.fixe[f];
    else if(f==='vue')fixe[f]=s.vals[f].indexOf('brut')>=0?'brut':s.vals[f][0];
    else fixe[f]=s.vals[f].find(cc=>estTotal(cc,libCode(s,axe,cc,f)))||s.vals[f][0];
  }
  const toutes=[];let unite='';
  valeurs.forEach(function(v,i){
    const ch={};for(const k in fixe)ch[k]=fixe[k];ch[champ]=v;
    const rows=filtrer(s,ch);
    unite=unite||uniteDe(rows);
    let pts=serieTemps(rows).pts;
    /* Glissement sur un an : un indice de prix se lit par sa hausse, pas par
       son niveau. Le point d'il y a un an doit exister, sinon pas de point. */
    if(cfg.glissement){
      const m={};pts.forEach(p=>{m[p.t]=p.v;});
      pts=pts.map(function(p){const tp=String(p.t).replace(/^(\d{4})/,y=>String(+y-1));const vp=m[tp];
        return (vp!=null&&vp!==0)?{t:p.t,x:p.x,v:(p.v/vp-1)*100}:null;}).filter(Boolean);
    }
    /* Cumul sur douze mois : une donnee mensuelle brute se lit en cumul, les
       saisons s'annulent. Seulement si les douze mois sont tous la. */
    if(cfg.cumul12){
      pts=pts.map(function(p,k){
        if(k<11)return null;const w=pts.slice(k-11,k+1);
        if(Math.abs((w[11].x-w[0].x)-11/12)>0.02)return null;
        return {t:p.t,x:p.x,v:w.reduce((a,b)=>a+b.v,0)};}).filter(Boolean);
    }
    if(pts.length)toutes.push({cle:v,lib:(cfg.libelles&&cfg.libelles[v])||libFacette(s,axe,champ,v),pts:pts,couleur:COULEURS[i%COULEURS.length]});
  });
  if(cfg.glissement)unite='pct';
  if(!toutes.length){sh.corps.innerHTML='<p class="note">Aucune valeur sur cette sélection.</p>';return;}
  /* Les boutons sont cumulatifs : on retire ou remet une courbe sans perdre les
     autres, et on ne peut pas toutes les eteindre. */
  const actives={};toutes.forEach(t=>{actives[t.cle]=true;});
  const barre=document.createElement('div');barre.className='choix';
  barre.innerHTML='<span>'+ech(cfg.libelleChoix||'Afficher')+'</span>';
  const btns={};
  toutes.forEach(function(t){
    const b=document.createElement('button');b.type='button';b.className='on courbe';
    b.setAttribute('style','--c:'+t.couleur);
    b.innerHTML='<i style="background:'+t.couleur+'"></i>'+ech(t.lib);
    b.addEventListener('click',function(){
      const n=Object.keys(actives).filter(k=>actives[k]).length;
      if(actives[t.cle]&&n<=1)return;
      actives[t.cle]=!actives[t.cle];
      b.className=actives[t.cle]?'on courbe':'courbe';
      dessiner();
    });
    btns[t.cle]=b;barre.appendChild(b);
  });
  sh.corps.appendChild(barre);
  const box=document.createElement('div');box.className='chartbox';
  box.innerHTML='<svg viewBox="0 0 1000 400" role="img"></svg><div class="tip" hidden></div>';
  sh.corps.appendChild(box);
  const zoneC=document.createElement('div');zoneC.className='explore';
  zoneC.innerHTML='<div class="valSel multi" hidden></div>'+
    '<div class="curseur"><label>Choisir une période</label>'+
    '<input type="range" min="0" max="0" value="0" step="1"><span class="exp-an"></span></div>';
  sh.corps.appendChild(zoneC);
  const leg=document.createElement('div');leg.className='legende';sh.corps.appendChild(leg);
  lienTelecharger(sh.sec,'ce graphique','Les courbes affichées, période par période, une colonne par courbe',function(){
    const series=toutes.filter(t=>actives[t.cle]);
    const vus={},ordre=[];
    for(const se of series)for(const p of se.pts){if(cfg.debut&&p.x<cfg.debut)continue;if(!(p.t in vus)){vus[p.t]=p.x;ordre.push(p.t);}}
    ordre.sort((a,b)=>vus[a]-vus[b]);
    const idx=series.map(se=>{const m={};se.pts.forEach(p=>{m[p.t]=p.v;});return m;});
    const corps=[['periode'].concat(series.map(se=>champTableur(se.lib))).join(';')]
      .concat(ordre.map(t=>[champTableur(t)].concat(idx.map(m=>nombreTableur(m[t]))).join(';'))).join('\n');
    telechargerTexte(nomTableur(cfg.titre),enteteTableur(sh.sec,['Unité : '+(cfg.glissement?'hausse sur un an, en %':unite||''),cfg.cumul12?'Cumul sur douze mois':''])+corps+'\n');
  });
  const curseur=zoneC.querySelector('input'),pastille=zoneC.querySelector('.exp-an'),cadre=zoneC.querySelector('.valSel');
  const svg=box.querySelector('svg'),tip=box.querySelector('.tip');
  const W=1000,H=400,gL=104,gR=24,gT=22,gB=34;
  function majCadre(){
    const series=toutes.filter(t=>actives[t.cle]);
    if(!series.length||!dates.length)return;
    const t=dates[Math.min(+curseur.value,dates.length-1)];
    pastille.textContent=libPeriodeMaj(t);
    let h='<span class="p">'+ech(libPeriodeMaj(t))+'</span><span class="lignes">';
    const xRef=(dates.length?vusX[t]:0);
    for(const se of series){
      let p=se.pts.find(x=>x.t===t),vieux=false;
      if(!p){
        /* Pas de point a cette date : on donne le dernier connu AVANT elle,
           en le datant. Faire disparaitre la courbe laisserait croire qu'elle
           n'existe pas, alors que c'est la source qui a un trou. */
        for(const x of se.pts){ if(x.x<=xRef&&(!p||x.x>p.x))p=x; }
        vieux=true;
      }
      if(p)h+='<span class="l1"><i style="background:'+se.couleur+'"></i>'+ech(se.lib)+
        ' <b>'+ech(fmtU(p.v,unite).court)+'</b>'+
        (vieux?'<small> ('+ech(libPeriode(p.t))+')</small>':'')+'</span>';
    }
    cadre.innerHTML=h+'</span>';cadre.hidden=false;
  }
  let dates=[],vusX={};
  function dessiner(){
    svg.innerHTML='';tip.hidden=true;
    const series=toutes.filter(t=>actives[t.cle]);
    let x0=Infinity,x1=-Infinity,mn=Infinity,mx=-Infinity;
    for(const se of series)for(const p of se.pts){
      if(cfg.debut&&p.x<cfg.debut)continue;
      if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.v<mn)mn=p.v;if(p.v>mx)mx=p.v;
    }
    if(!isFinite(x0))return;
    const estPct=/pct|%/.test(String(unite||'').toLowerCase());
    const pad=(mx-mn)*0.04||1;
    const colleAZero=(mn>=0&&mn<=mx*0.35);
    const y0=(mn<0||estPct||!colleAZero)?mn-pad:0,y1=mx+pad;
    const X=x=>gL+(x-x0)*(W-gL-gR)/((x1-x0)||1);
    const Y=v=>gT+(y1-v)*(H-gT-gB)/((y1-y0)||1);
    grilleYc(svg,y0,y1,Y,gL,W,gR,/meur|millions d/.test(String(unite||'').toLowerCase())?1000:1);
    grilleXc(svg,Math.floor(x0),Math.ceil(x1),X,H,gB);
    for(const se of series){
      let d='',n=0;
      for(const p of se.pts){if(cfg.debut&&p.x<cfg.debut)continue;d+=(n++?'L':'M')+X(p.x).toFixed(1)+' '+Y(p.v).toFixed(1);}
      if(!n)continue;
      svg.appendChild(el('path',{d:d,fill:'none',stroke:se.couleur,'stroke-width':2.4,'stroke-linejoin':'round','stroke-linecap':'round'}));
      const der=se.pts[se.pts.length-1];
      svg.appendChild(el('circle',{cx:X(der.x),cy:Y(der.v),r:3.8,fill:se.couleur}));
    }
    const uy=cfg.uniteY||(estPct?'en %':(unite||''));
    if(uy){const ty=el('text',{x:6,y:gT-6,'font-size':12.5,fill:'var(--muet)','font-weight':600});ty.textContent=uy;svg.appendChild(ty);}
    /* Reticule : sans lui, on voit des courbes mais jamais a quelle date. */
    const regle=el('line',{y1:gT,y2:H-gB,stroke:'#B9C2D4','stroke-width':1,'stroke-dasharray':'3 3',visibility:'hidden'});
    svg.appendChild(regle);
    const zone2=el('rect',{x:gL,y:gT,width:W-gL-gR,height:H-gT-gB,fill:'transparent'});
    const montrer=function(e){
      const r=svg.getBoundingClientRect();
      const px=(e.touches&&e.touches.length)?e.touches[0].clientX:e.clientX;
      const xc=x0+((px-r.left)*(W/r.width)-gL)*(x1-x0)/(W-gL-gR);
      let ref=null,dm=Infinity;
      for(const p of series[0].pts){const d=Math.abs(p.x-xc);if(d<dm){dm=d;ref=p;}}
      if(!ref)return;
      regle.setAttribute('x1',X(ref.x));regle.setAttribute('x2',X(ref.x));regle.setAttribute('visibility','visible');
      let h='<div class="t">'+ech(libPeriodeMaj(ref.t))+'</div>';
      for(const se of series){
        let pr=null,d2=Infinity;
        for(const p of se.pts){const d=Math.abs(p.x-ref.x);if(d<d2){d2=d;pr=p;}}
        if(pr&&d2<0.5)h+='<div class="r"><span class="d" style="background:'+se.couleur+'"></span>'+ech(se.lib)+' <b>'+ech(fmtU(pr.v,unite).court)+'</b></div>';
      }
      tip.innerHTML=h;tip.hidden=false;
      const rb=box.getBoundingClientRect();let pxx=X(ref.x)/W*rb.width;const w=tip.offsetWidth;
      tip.style.left=Math.max(w/2+4,Math.min(rb.width-w/2-4,pxx))+'px';
    };
    zone2.addEventListener('mousemove',montrer);
    zone2.addEventListener('touchstart',montrer,{passive:true});
    zone2.addEventListener('touchmove',montrer,{passive:true});
    zone2.addEventListener('mouseleave',function(){regle.setAttribute('visibility','hidden');tip.hidden=true;});
    svg.appendChild(zone2);
    const vus={};dates=[];vusX={};
    for(const se of series)for(const p of se.pts){
      if(cfg.debut&&p.x<cfg.debut)continue;
      if(!vus[p.t]){vus[p.t]=p.x;vusX[p.t]=p.x;dates.push(p.t);}
    }
    dates.sort((a,b)=>vus[a]-vus[b]);
    curseur.max=Math.max(0,dates.length-1);curseur.value=dates.length-1;
    majCadre();
    /* Plus de legende separee : le cadre de gauche donne deja chaque courbe
       avec sa couleur et sa valeur a la date choisie. */
    leg.innerHTML='';
  }
  curseur.addEventListener('input',majCadre);
  dessiner();
}

'use strict';
/* SUIVI-ECO - matrice des liens avec chaque pays et fiche pays, page commerce.html.
   Indicateur, pas simulation (PLAN.md, chantier 4, interdependances internationales,
   14/12/2026). Tout est lu au depot ; les seuls calculs sont des conversions en euros
   et des soldes, marques comme tels. Stocks et flux annuels sont separes ; les blocs
   ne sont jamais additionnes entre eux (les titres detenus par les banques figurent a
   la fois dans les positions bancaires et dans les titres : double compte). */
(function(){
const F={
 biens:'ECO/series/M5_ECHANGES_PAYS_1988-2025.csv',
 services:'ECO/series/M5_SERVICES_PAYS_2010-2025.csv',
 dette:'ECO/series/M5_DETTE_PAR_PAYS_2001-2025.csv',
 ide:'ECO/series/M5_INVESTISSEMENT_DIRECT_PAYS.csv',
 banques:'ECO/series/M5_BANQUES_PAR_PAYS.csv',
 change:'ECO/series/M1_TAUX_CHANGE_MENSUEL.csv',
 pays:'ECO/series/M5_PAYS.csv',
 iso:'ECO/series/M5_CORRESPONDANCE_ISO.csv',
 monde:'ECO/series/M8_CONJONCTURE_MONDE_2000-2025.csv',
 changeAn:'ECO/series/M1_TAUX_CHANGE_ANNUEL_1999-2025.csv',
 familles:'ECO/series/M8_DEPENDANCES_FAMILLES_2024.csv',
 substitution:'ECO/series/M8_SUBSTITUTION_2024.csv',
 offre:'ECO/series/M8_OFFRE_MONDIALE_2023.csv'
};
/* [cle, fichier, grandeur, libelle, sens : 'fr' = de la France vers le pays / ce que la France detient, 'pays' = l'inverse] */
const MESURES=[
 ['bx','biens','exportations','Biens exportés vers le pays','fr','flux'],
 ['bm','biens','importations','Biens importés du pays','pays','flux'],
 ['sx','services','services_exportes','Services exportés','fr','flux'],
 ['sm','services','services_importes','Services importés','pays','flux'],
 ['rr','ide','revenus_id_recus_du_pays','Revenus des investissements directs reçus du pays','fr','flux'],
 ['rv','ide','revenus_id_verses_au_pays','Revenus des investissements directs versés au pays','pays','flux'],
 ['if','ide','id_france_dans_le_pays','Investissements directs de la France dans le pays','fr','stock'],
 ['ip','ide','id_du_pays_en_france','Investissements directs du pays en France','pays','stock'],
 ['tf','dette','titres_du_pays_detenus_par_la_france','Titres de dette du pays détenus en France','fr','stock'],
 ['tp','dette','titres_francais_detenus_par_le_pays','Titres de dette français détenus dans le pays','pays','stock'],
 ['tpf','dette','titres_publics_du_pays_detenus_par_la_france','dont titres publics du pays détenus en France','fr','stock'],
 ['tpp','dette','titres_publics_francais_detenus_par_le_pays','dont dette publique française détenue dans le pays','pays','stock'],
 ['cf','banques','creances_des_banques_en_france','Créances des banques situées en France sur le pays','fr','stock'],
 ['ef','banques','engagements_des_banques_en_france','Engagements des banques situées en France envers le pays','pays','stock'],
 ['cp','banques','creances_sur_la_france','Vu du pays : créances de ses banques sur la France','pays','stock'],
 ['ep','banques','engagements_envers_la_france','Vu du pays : engagements de ses banques envers la France','fr','stock']
];
const SOURCES={biens:'Eurostat, échanges de biens corrigés (M5_ECHANGES_PAYS)',services:'Banque de France, balance des paiements (M5_SERVICES_PAYS)',
 dette:'FMI, enquête coordonnée sur les portefeuilles (M5_DETTE_PAR_PAYS) ; dollars convertis',ide:'Eurostat, investissements directs, contrepartie immédiate (M5_INVESTISSEMENT_DIRECT_PAYS)',
 banques:'BRI, statistiques bancaires territoriales (M5_BANQUES_PAR_PAYS) ; dollars convertis'};
/* soldes calcules : [cle, libelle, plus, moins, type] */
const SOLDES=[
 ['sb','Solde des biens','bx','bm','flux'],['ss','Solde des services','sx','sm','flux'],['sr','Solde des revenus d’investissement direct','rr','rv','flux'],
 ['ni','Investissements directs, position nette','if','ip','stock'],['nt','Titres de dette, position nette','tf','tp','stock'],['nb','Banques en France, position nette','cf','ef','stock']
];

function lire(txt){
 const L=txt.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#'));
 const cols=L.shift().split(';');
 return L.map(l=>{const v=l.split(';');const o={};cols.forEach((k,i)=>o[k]=v[i]);return o;});
}
const md=v=>v==null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1,minimumFractionDigits:1}).format(v/1000);
const mois=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}

function construire(T){
 const lib={};for(const r of lire(T.pays))if(r.type==='PAYS')lib[r.code]=r.libelle; /* les agregats (monde, Union) ne sont pas des pays */
 const i3={};for(const r of lire(T.iso)){i3[r.iso3]=r.iso2;if(r.libelle_fr&&lib[r.iso2])lib[r.iso2]=r.libelle_fr;}
 const usd={};for(const r of lire(T.change))if(r.code==='USD')usd[r.annee+'-'+r.periode]=+r.valeur;
 const V={},per={},taux={};
 for(const [k,f,g] of MESURES){
  const rows=lire(T[f]).filter(r=>r.grandeur===g&&r.niveau!=='BDP'&&r.niveau!=='BRI');
  let der='';for(const r of rows){const p=r.annee+(r.periode?'-'+r.periode:'');if(p>der)der=p;}
  per[k]=der;
  /* conversion des dollars : moyenne mensuelle de la BCE du dernier mois de la periode */
  let tx=1;
  if(rows.length&&rows[0].unite==='MUSD'){const m=/^(\d{4})(?:-T(\d))?$/.exec(der);const mo=m[2]?('M'+String(+m[2]*3).padStart(2,'0')):'M12';tx=usd[m[1]+'-'+mo];taux[k]={tx,mois:mois[+mo.slice(1)-1]+' '+m[1]};}
  for(const r of rows){if(r.annee+(r.periode?'-'+r.periode:'')!==der)continue;
   let c=r.code;if(r.niveau==='ISO3')c=i3[c];if(!c||!lib[c])continue;
   (V[c]=V[c]||{})[k]=+r.valeur/(tx||1);}
 }
 for(const c in V)for(const [k,,a,b] of SOLDES){const x=V[c][a],y=V[c][b];if(x!=null&&y!=null)V[c][k]=x-y;} /* un solde seulement si les deux sens sont publies */
 /* Rapport de force : chacun rapporte a son PIB (Banque mondiale, dollars convertis au cours moyen de l'annee) */
 const pib={};let anP='';for(const r of lire(T.monde))if(r.grandeur==='pib_courant'&&r.annee>anP)anP=r.annee;
 let usdAn=null;for(const r of lire(T.changeAn))if(r.code==='USD'&&r.annee===anP)usdAn=+r.valeur;
 for(const r of lire(T.monde))if(r.grandeur==='pib_courant'&&r.annee===anP&&i3[r.code])pib[i3[r.code]]=+r.valeur/1e6/usdAn;
 const pFR=pib.FR;
 for(const c in V){const v=V[c],p=pib[c];if(!p||!pFR)continue;
  const s=(a,b)=>(v[a]||0)+(v[b]||0);
  v.vp=s('bm','sm');v.vf=s('bx','sx');v.vs=v.vf-v.vp;v.ap0=s('ip','tp');v.af0=s('if','tf');
  v.dp=s('bm','sm')/p;v.df=s('bx','sx')/pFR;if(v.df)v.rc=v.dp/v.df;
  v.ap=s('ip','tp')/p;v.af=s('if','tf')/pFR;if(v.af&&!(v.ip==null&&v.if==null))v.rf=v.ap/v.af; /* sans investissements directs publies, pas de rapport */
  v.partC=v.sm==null||v.sx==null;v.partF=[v.ip,v.tp,v.if,v.tf].some(x=>x==null);v.place=v.ap>0.5;}
 /* Fournisseurs strategiques : part du pays dans les achats francais d'une famille (2024) et
    capacite du reste du monde, sans ce pays, a la remplacer (offre mondiale 2023, un produit
    representatif par famille) : N = exportations mondiales hors pays / achats francais au pays. */
 const sub={};for(const r of lire(T.substitution))sub[r.famille]=r;
 const off={};for(const r of lire(T.offre))(off[r.code]=off[r.code]||{})[r.code2]=+r.valeur;
 const fam={};for(const r of lire(T.familles))if(r.grandeur==='importations')(fam[r.code]=fam[r.code]||{})[r.code2]=+r.valeur;
 for(const f in fam){const s=sub[f];if(!s)continue;const o=off[s.produit]||{},W=o.MONDE,imp=+s.importations_france_USD;if(!W||!imp)continue;
  const d=fam[f],T_=Object.values(d).reduce((a,b)=>a+b,0);
  for(const c in d){const part=d[c]/T_;if(part<0.25||!V[c])continue;
   (V[c].fournit=V[c].fournit||[]).push({famille:f.replace(/_/g,' '),part,montant:d[c],n:(W-(o[c]||0))/(imp*part)});}}
 return {V,lib,per,taux,force:{annee:anP,usd:usdAn,pFR}};
}

function libPer(p){const m=/^(\d{4})-T(\d)$/.exec(p);return m?m[2]+(m[2]==='1'?'er':'e')+' trimestre '+m[1]:p;}

function installer(M){
 const ancre=document.getElementById('zone');
 const sec=el('section',null,'panneau simPanneau');
 const tete=el('div',null,'pan-tete');const td=el('div');
 td.append(el('h2','Ce qui lie la France à chaque pays : la matrice'),el('p','Pour chaque pays, ce que la France lui vend et lui achète chaque année (flux), et ce que l’un détient sur l’autre (stocks), en milliards d’euros, à la dernière date publiée de chaque source. Clique sur un pays pour sa fiche. Les blocs ne s’additionnent pas entre eux : les titres que détiennent les banques sont aussi dans les positions bancaires. La vue « Rapport de force » rapporte ce que chacun perdrait à sa propre taille.'));
 tete.append(td);sec.append(tete);const corps=el('div',null,'corps');sec.append(corps);
 const barre=el('div',null,'agLigne');
 const vue=el('select');[['flux','Flux annuels'],['stock','Stocks (encours)'],['force','Rapport de force']].forEach(([v,l])=>{const o=el('option',l);o.value=v;vue.append(o);});
 const seuilL=el('label',null,'simChamp');seuilL.append(el('span','Seuil « difficile à remplacer » : le reste du monde vend moins de'));const seuil=el('input');seuil.type='number';seuil.min=1;seuil.max=200;seuil.step=1;seuil.value=10;seuilL.append(seuil,el('span','fois ce que la France achète au pays','agPetit'));
 const cherche=el('input');cherche.type='search';cherche.placeholder='Chercher un pays';cherche.className='simCherche';
 barre.append(vue,cherche);corps.append(barre);corps.append(seuilL);
 const tabZone=el('div',null,'simDefile');corps.append(tabZone);
 /* carte : un indicateur de la matrice par pays, sur le fond Natural Earth (code a2) */
 const carteZone=el('div');corps.append(carteZone);
 const CARTES=[['vs','Solde des échanges de biens et services avec le pays (Md€, + : la France vend plus)','MEUR',1],['rc','Rapport commercial (> 1 : le pays dépend plus de la France)','',1],['rf','Rapport des avoirs (> 1 : le pays dépend plus de la France)','',1],['dp','Ventes du pays à la France, en % de son PIB','pct',100],['bm','Biens importés du pays (Md€)','MEUR',1]];
 let carte=null;const choixC=el('select');CARTES.forEach(([k,l])=>{const o=el('option','Carte : '+l);o.value=k;choixC.append(o);});
 function dessinerCarte(){
  if(typeof composantCarte!=='function'||!window.FOND_MONDE)return;
  if(!carte){carteZone.append(choixC);carte=composantCarte(carteZone,window.FOND_MONDE,'a2');const ex=carteZone.querySelector('.explore');if(ex)ex.style.display='none';choixC.onchange=dessinerCarte;}
  const [k,l,u,f]=CARTES.find(c=>c[0]===choixC.value);const vals={};
  for(const c in M.V){const x=M.V[c][k];if(x==null||!isFinite(x))continue;if((k==='rc'||k==='rf')&&x>100)continue;vals[c]=x*f;}
  carte.dessiner(vals,u,l);
  carte.meta.textContent='Sources et dates : celles de la matrice ci-dessus. Les rapports au-delà de 100 ne sont pas coloriés (dénominateur presque nul). Les pays sans contour sur le fond au 110e millionième (micro-États) ne figurent pas.';
 }
 const fiche=el('div');corps.append(fiche);
 let tri=null;
 const pc=x=>x==null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2,minimumFractionDigits:2}).format(x*100)+' %';
 const rx=x=>x==null?'—':x>100?'plus de 100':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2,minimumFractionDigits:2}).format(x); /* au-dela, le denominateur est presque nul : seul l'ordre de grandeur a un sens */
 const mdv=x=>x==null?'—':md(x);
 const FORCE=[['vp','Le pays vend à la France','Md€ par an',mdv],['vf','La France vend au pays','Md€ par an',mdv],['vs','Solde','Md€, + : la France vend plus',mdv],
  ['dp','Ventes du pays à la France','en % du PIB du pays',pc],['df','Ventes de la France au pays','en % du PIB français',pc],['rc','Rapport commercial','> 1 : le pays dépend plus',rx],
  ['ap0','Avoirs du pays en France','Md€',mdv],['af0','Avoirs de la France chez lui','Md€',mdv],['rf','Rapport des avoirs','> 1 : le pays dépend plus',rx],
  ['irr','Difficile à remplacer','sous le seuil choisi',null]];
 function colonnes(){
  const t=vue.value;
  if(t==='force')return FORCE.map(f=>[f[0],f[1],f[2],f[3]]).concat([['note','Lecture','','']]);
  return MESURES.filter(m=>m[5]===t&&!['tpf','tpp','cp','ep'].includes(m[0])).map(m=>[m[0],m[3],per(m[0])]).concat(SOLDES.filter(s=>s[4]===t).map(s=>[s[0],s[1],'calculé']));
 }
 function per(k){return libPer(M.per[k]);}
 const nf1=x=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1,minimumFractionDigits:1}).format(x);
 function difficiles(v){const S=+seuil.value||10;return (v.fournit||[]).filter(x=>x.n<S).sort((a,b)=>a.n-b.n);}
 function lecture(v){const n=[];if(v.dp==null)return 'PIB du pays absent';if(v.partC)n.push('commerce partiel');if(v.partF)n.push('avoirs partiels');if(v.place)n.push('place financière probable');return n.join(', ');}
 function rendre(){
  const cols=colonnes();if(!tri||!cols.find(c=>c[0]===tri))tri=cols[0][0];
  const q=cherche.value.trim().toLowerCase();
  let pays=Object.keys(M.V).filter(c=>!q||(M.lib[c]||'').toLowerCase().includes(q)||c.toLowerCase()===q);
  if(vue.value==='force'&&!q)pays=pays.filter(c=>M.V[c].dp!=null);
  pays.sort((a,b)=>Math.abs(M.V[b][tri]||0)-Math.abs(M.V[a][tri]||0));
  const lim=q?pays.length:40;
  const tab=el('table',null,'simTab');const th=el('tr');th.append(el('th','Pays'));
  for(const [k,l,p] of cols){const h=el('th',null,'simTri'+(k===tri?' actif':''));h.append(el('span',l),el('br'),el('span',p,'agPetit'));h.onclick=()=>{tri=k;rendre();};th.append(h);}
  tab.append(th);
  for(const c of pays.slice(0,lim)){const tr=el('tr',null,'simClic');tr.append(el('td',M.lib[c]+' ('+c+')'));const v=M.V[c];
   for(const [k,,,f] of cols){if(k==='note'){tr.append(el('td',lecture(v),'agPetit'));continue;}if(k==='irr'){tr.append(el('td',difficiles(v).map(x=>x.famille+' ('+nf1(x.n)+' fois)').join(', '),'agPetit'));continue;}tr.append(el('td',f?f(v[k]):md(v[k])));}
   tr.onclick=()=>montrer(c);tab.append(tr);}
  tabZone.replaceChildren(tab);
  if(!q&&pays.length>lim)tabZone.append(el('p',(pays.length-lim)+' autres pays : utilise la recherche. Clique sur un en-tête pour trier.','agPetit'));
 }
 function montrer(c,sansDefiler){
  courant=c;fiche.replaceChildren();const v=M.V[c];
  fiche.append(el('h3','Fiche pays : '+M.lib[c],'simH'));
  for(const [type,titre] of [['flux','Flux annuels'],['stock','Stocks (encours)']]){
   fiche.append(el('h3',titre,'simH'));
   const tab=el('table',null,'simTab');const th=el('tr');['','Milliards d’euros','Date','Source'].forEach(t=>th.append(el('th',t)));tab.append(th);
   for(const [k,f,,l,,t] of MESURES){if(t!==type)continue;const tr=el('tr');
    const src=SOURCES[f]+(M.taux[k]?', au cours moyen de '+M.taux[k].mois+' ('+new Intl.NumberFormat('fr-FR',{maximumFractionDigits:4}).format(M.taux[k].tx)+' dollar pour 1 euro, BCE)':'');
    tr.append(el('td',l),el('td',v[k]==null?'non disponible':md(v[k])),el('td',per(k)),el('td',src,'agPetit'));tab.append(tr);}
   for(const [k,l,,,t] of SOLDES){if(t!==type)continue;const tr=el('tr');tr.append(el('td',l),el('td',md(v[k])),el('td','calculé'),el('td','Différence des deux lignes correspondantes','agPetit'));tab.append(tr);}
   fiche.append(tab);
  }
  if(v.dp!=null){
   fiche.append(el('h3','Rapport de force','simH'));
   const fz=M.force,an=fz.annee;
   [ 'En euros : le pays vend à la France '+md(v.vp)+' Md€ par an, la France lui vend '+md(v.vf)+' Md€ ; solde '+md(v.vs)+' Md€ ('+(v.vs<0?'si les échanges s’arrêtaient, le pays perdrait plus de ventes que la France':'si les échanges s’arrêtaient, la France perdrait plus de ventes que le pays')+'). Avoirs : '+md(v.ap0)+' Md€ du pays en France, '+md(v.af0)+' Md€ de la France chez lui.',
     'Commerce : le pays vend à la France l’équivalent de '+pc(v.dp)+' de son PIB ; la France lui vend l’équivalent de '+pc(v.df)+' du sien. Rapport : '+rx(v.rc)+(v.rc>1?' : le pays dépend plus de ce débouché que la France.':' : la France dépend plus de ce débouché que le pays.')+(v.partC?' Partiel : les services manquent pour ce pays.':''),
     'Avoirs : le pays détient en France (investissements directs et titres de dette) l’équivalent de '+pc(v.ap)+' de son PIB ; la France détient chez lui l’équivalent de '+pc(v.af)+' du sien. Rapport : '+rx(v.rf)+'.'+(v.partF?' Partiel : une partie des avoirs n’est pas publiée pour ce pays.':'')+(v.place?' Place financière probable (avoirs en France supérieurs à la moitié de son PIB) : des fonds y transitent, à lire avec prudence.':''),
     'PIB de '+an+' de la Banque mondiale (M8_CONJONCTURE_MONDE), convertis au cours moyen de '+an+' ('+new Intl.NumberFormat('fr-FR',{maximumFractionDigits:4}).format(fz.usd)+' dollar pour 1 euro, M1_TAUX_CHANGE_ANNUEL) ; calculé. Les positions bancaires sont laissées hors de ces rapports pour éviter le double compte. Ces rapports ne disent rien de la volonté politique de négocier ; un fournisseur qu’on ne peut pas remplacer pèse plus que son montant (voir les dépendances stratégiques).'
   ].forEach(t=>fiche.append(el('p',t,'agPetit')));
  }
  if(v.fournit&&v.fournit.length){
   fiche.append(el('h3','Fournisseur de produits stratégiques','simH'));
   const S=+seuil.value||10;const tb=el('table',null,'simTab');const h=el('tr');['Famille','Part des achats français (2024)','Achats français au pays','Le reste du monde vend…','Lecture'].forEach(t=>h.append(el('th',t)));tb.append(h);
   for(const x of v.fournit.sort((a,b)=>a.n-b.n)){const tr=el('tr');tr.append(el('td',x.famille),el('td',nf1(x.part*100)+' %'),el('td',x.montant<1e8?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(x.montant/1e6)+' M€':md(x.montant/1e6)+' Md€'),el('td',nf1(x.n)+' fois ce qu’on lui achète'),el('td',x.n<S?'difficile à remplacer':'remplaçable sur le papier'));tb.append(tr);}
   fiche.append(tb);
   fiche.append(el('p','Familles dont le pays fournit au moins un quart des achats français (M8_DEPENDANCES_FAMILLES, 2024). « Le reste du monde vend N fois » : exportations mondiales sans ce pays (M8_OFFRE_MONDIALE, 2023, un produit représentatif par famille, M8_SUBSTITUTION) divisées par ce que la France achète au pays ; calculé. Seuil réglable au-dessus de la matrice, '+S+' fois ici. Limites : ce que vendent les autres est déjà acheté par leurs clients ; un fournisseur européen peut n’être qu’un point de passage.','agPetit'));
  }
  const nd=el('details',null,'simHyp');nd.append(el('summary','Ce qui n’existe pas pays par pays'));
  ['Un solde n’est affiché que si les deux sens sont publiés ; les noms de pays viennent de la norme ISO 3166 (M5_CORRESPONDANCE_ISO).',
   'Les échéances de remboursement par pays détenteur, la ventilation des détenteurs (banque centrale, banques, assureurs, fonds) par pays et la nationalité des détenteurs ne sont pas publiées : non disponibles.',
   'Le pays du détenteur est celui où le titre est conservé, pas celui de l’épargnant final : Luxembourg, Irlande et îles Caïmans abritent des fonds dont les porteurs sont ailleurs.',
   'La dette publique française détenue par pays n’est publiée que par 24 pays ; la plus grande partie des détenteurs étrangers reste non identifiée (voir l’en-tête de M5_DETTE_PAR_PAYS).',
   'Les investissements directs sont comptés au premier pays de contrepartie (Pays-Bas, Luxembourg servent de relais), pas au pays de l’investisseur final.'
  ].forEach(t=>nd.append(el('p',t,'agPetit')));
  fiche.append(nd);if(!sansDefiler)fiche.scrollIntoView({behavior:'smooth'});
 }
 vue.onchange=()=>{tri=null;rendre();seuilL.style.display=vue.value==='force'?'':'none';};cherche.oninput=rendre;seuil.onchange=()=>{rendre();if(courant)montrer(courant,true);};seuilL.style.display='none';
 let courant=null;
 ancre.parentNode.insertBefore(sec,ancre);
 rendre();dessinerCarte();
}

async function demarrer(){
 const ancre=document.getElementById('zone');if(!ancre)return;
 const att=el('p','Lecture des liens avec chaque pays…','agPetit');ancre.parentNode.insertBefore(att,ancre);
 try{const ks=Object.keys(F),tx=await Promise.all(ks.map(k=>ghTexte(F[k])));const T={};ks.forEach((k,i)=>T[k]=tx[i]);const M=construire(T);att.remove();installer(M);}
 catch(e){att.textContent='Lecture impossible : '+e.message;}
}
if(typeof module!=='undefined')module.exports={construire,F};
else{window.MatriceEco={construire,F};if(window.MATRICE_PAGE!==false){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',demarrer);else demarrer();}}
})();

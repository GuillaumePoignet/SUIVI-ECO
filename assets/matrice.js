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
  for(const c in d){const part=d[c]/T_;if(part<0.10||!V[c])continue;
   (V[c].fournit=V[c].fournit||[]).push({famille:f.replace(/_/g,' '),part,montant:d[c],n:(W-(o[c]||0))/(imp*part)});}}
 return {V,lib,per,taux,force:{annee:anP,usd:usdAn,pFR}};
}

function libPer(p){const m=/^(\d{4})-T(\d)$/.exec(p);return m?m[2]+(m[2]==='1'?'er':'e')+' trimestre '+m[1]:p;}

function installer(M){
 const ancre=document.getElementById('zone');
 const nf=(x,d)=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:d,minimumFractionDigits:d}).format(x);
 const pc=x=>x==null?'—':nf(x*100,2)+' %';
 const sec=el('section',null,'panneau simPanneau');
 const tete=el('div',null,'pan-tete');const td=el('div');
 td.append(el('h2','Ce qui lie la France à chaque pays'),el('p','Pour chaque pays : ce qu’on s’échange chaque année, qui dépend le plus de l’autre, et les produits stratégiques qu’il nous fournit. Clique sur un pays pour sa fiche complète. Montants en milliards d’euros, à la dernière date publiée.'));
 tete.append(td);sec.append(tete);const corps=el('div',null,'corps');sec.append(corps);
 const barre=el('div',null,'agLigne');
 const vue=el('select');[['synthese','Vue d’ensemble : qui dépend de qui'],['flux','Détail : échanges annuels'],['stock','Détail : ce que chacun détient chez l’autre']].forEach(([v,l])=>{const o=el('option',l);o.value=v;vue.append(o);});
 const cherche=el('input');cherche.type='search';cherche.placeholder='Chercher un pays';cherche.className='simCherche';
 barre.append(vue,cherche);corps.append(barre);
 const seuilL=el('label',null,'simChamp');seuilL.append(el('span','Un produit est « difficile à remplacer » si le reste du monde en vend moins de'));const seuil=el('input');seuil.type='number';seuil.min=1;seuil.max=200;seuil.step=1;seuil.value=10;seuilL.append(seuil,el('span','fois ce que la France achète à ce pays (seuil réglable)','agPetit'));corps.append(seuilL);
 const tabZone=el('div',null,'simDefile');corps.append(tabZone);
 const fiche=el('div',null,'simFiche');corps.append(fiche);
 const carteZone=el('div');corps.append(carteZone);
 const S=()=>+seuil.value||10;
 const difficiles=v=>(v.fournit||[]).filter(x=>x.n<S()).sort((a,b)=>a.n-b.n);
 /* qui depend le plus : rapport des dependances, dit en mots */
 function quiDepend(r,objet){
  if(r==null)return '—';
  if(r>=1.25)return 'Le pays, '+(r>100?'plus de 100':nf(r,1))+' fois plus';
  if(r<=0.8)return 'La France, '+(1/r>100?'plus de 100':nf(1/r,1))+' fois plus';
  return 'À peu près égal ('+nf(r,2)+')';
 }
 function strat(v){
  const d=difficiles(v),autres=(v.fournit||[]).length-d.length;
  if(!d.length&&!autres)return '—';
  const n=d.length+autres;
  return n+' famille'+(n>1?'s':'')+(d.length?', dont '+d.length+' difficile'+(d.length>1?'s':'')+' à remplacer : '+d.map(x=>x.famille.toLowerCase()).join(', '):(n>1?', toutes remplaçables':', remplaçable'));
 }
 const mdv=x=>x==null?'—':md(x);
 const COLS={
  synthese:[['vp','La France lui achète','Md€ par an, biens et services',v=>mdv(v.vp)],['vf','La France lui vend','Md€ par an',v=>mdv(v.vf)],['vs','Solde','Md€, + : la France vend plus',v=>mdv(v.vs)],
   ['rc','Commerce : qui dépend le plus de l’autre','rapporté à la taille de chacun ; de 0,8 à 1,25 : à peu près égal',v=>quiDepend(v.rc)],['rf','Avoirs : qui a le plus à perdre','placements et entreprises chez l’autre, rapportés à la taille',v=>quiDepend(v.rf)],
   ['strat','Produits stratégiques qu’il nous fournit','familles dont il fournit au moins 10 % de nos achats',v=>strat(v)]],
  flux:MESURES.filter(m=>m[5]==='flux').map(m=>[m[0],m[3],libPer(M.per[m[0]]),v=>md(v[m[0]])]).concat(SOLDES.filter(x=>x[4]==='flux').map(x=>[x[0],x[1],'calculé',v=>md(v[x[0]])])),
  stock:MESURES.filter(m=>m[5]==='stock'&&!['tpf','tpp','cp','ep'].includes(m[0])).map(m=>[m[0],m[3],libPer(M.per[m[0]]),v=>md(v[m[0]])]).concat(SOLDES.filter(x=>x[4]==='stock').map(x=>[x[0],x[1],'calculé',v=>md(v[x[0]])]))
 };
 let tri='vp',courant=null;
 function cle(v,k){if(k==='strat')return difficiles(v).length*1000+(v.fournit||[]).length;if(k==='rc'||k==='rf')return v[k]==null?-1:Math.abs(Math.log(v[k]));return Math.abs(v[k]||0);}
 function rendre(){
  const cols=COLS[vue.value];if(!cols.find(c=>c[0]===tri))tri=cols[0][0];
  seuilL.style.display=vue.value==='synthese'?'':'none';
  const q=cherche.value.trim().toLowerCase();
  let pays=Object.keys(M.V).filter(c=>!q||(M.lib[c]||'').toLowerCase().includes(q)||c.toLowerCase()===q);
  pays.sort((a,b)=>cle(M.V[b],tri)-cle(M.V[a],tri));
  const lim=q?pays.length:30;
  const tab=el('table',null,'simTab');const th=el('tr');th.append(el('th','Pays'));
  for(const [k,l,p] of cols){const h=el('th',null,'simTri'+(k===tri?' actif':''));h.append(el('span',l),el('br'),el('span',p,'agPetit'));h.onclick=()=>{tri=k;rendre();};th.append(h);}
  tab.append(th);
  for(const c of pays.slice(0,lim)){const v=M.V[c],tr=el('tr',null,'simClic');tr.append(el('td',M.lib[c]));for(const [k,,,f] of cols)tr.append(el('td',f(v),k==='strat'?'agPetit':null));tr.onclick=()=>montrer(c);tab.append(tr);}
  tabZone.replaceChildren(tab);
  tabZone.append(el('p',(!q&&pays.length>lim?(pays.length-lim)+' autres pays : utilise la recherche. ':'')+'Clique sur un en-tête pour trier, sur un pays pour sa fiche.','agPetit'));
 }
 function tableau(lignes,entetes){const t=el('table',null,'simTab');const h=el('tr');entetes.forEach(x=>h.append(el('th',x)));t.append(h);for(const l of lignes){const tr=el('tr');l.forEach((x,i)=>tr.append(el('td',x,i===l.length-1&&entetes.length>3?'agPetit':null)));t.append(tr);}return t;}
 function montrer(c,sansDefiler){
  courant=c;fiche.replaceChildren();const v=M.V[c],fz=M.force;
  const ferme=el('button','Fermer la fiche','lienbtn');ferme.type='button';ferme.onclick=()=>{fiche.replaceChildren();courant=null;};
  fiche.append(el('h3',M.lib[c],'simTitreFiche'),ferme);
  /* en bref */
  const bref=[];
  if(v.vp!=null&&v.vf!=null)bref.push('Chaque année, la France lui achète '+md(v.vp)+' Md€ de biens et services et lui en vend '+md(v.vf)+' Md€ : '+(v.vs<0?'la France achète plus qu’elle ne vend ('+md(-v.vs)+' Md€). Si les échanges s’arrêtaient, le pays perdrait plus de ventes que la France.':'la France vend plus qu’elle n’achète ('+md(v.vs)+' Md€). Si les échanges s’arrêtaient, la France perdrait plus de ventes que le pays.'));
  if(v.rc!=null)bref.push('Rapporté à la taille de chacun : '+(v.rc>=1.25?'le pays dépend '+nf(v.rc,1)+' fois plus de la France que la France de lui ('+pc(v.dp)+' de son PIB contre '+pc(v.df)+' du PIB français).':v.rc<=0.8?'la France dépend '+nf(1/v.rc,1)+' fois plus de ce pays que lui d’elle ('+pc(v.df)+' du PIB français contre '+pc(v.dp)+' du sien).':'dépendance à peu près égale ('+pc(v.dp)+' de son PIB, '+pc(v.df)+' du PIB français).'));
  if(v.ap0!=null&&(v.ap0||v.af0))bref.push('Avoirs (placements et entreprises) : le pays détient '+md(v.ap0)+' Md€ en France, la France '+md(v.af0)+' Md€ chez lui'+(v.rf!=null?' ; rapporté à la taille, '+(v.rf>=1.25?'le pays a le plus à perdre.':v.rf<=0.8?'la France a le plus à perdre.':'l’exposition est comparable.'):'.')+(v.place?' Place financière : des fonds y transitent, à lire avec prudence.':''));
  const d=difficiles(v);
  bref.push((v.fournit||[]).length?('Produits stratégiques : il fournit au moins 10 % de nos achats dans '+v.fournit.length+' famille'+(v.fournit.length>1?'s':'')+(d.length?', dont '+d.length+' difficile'+(d.length>1?'s':'')+' à remplacer ('+d.map(x=>x.famille.toLowerCase()).join(', ')+').':', toutes remplaçables ailleurs sur le papier.')):'Produits stratégiques : il ne fournit 10 % de nos achats dans aucune des familles suivies.');
  if(v.partC||v.partF)bref.push('Données partielles : '+[v.partC?'services non publiés':'',v.partF?'une partie des avoirs non publiée':''].filter(Boolean).join(', ')+'.');
  const ul=el('ul',null,'simBref');bref.forEach(t=>ul.append(el('li',t)));fiche.append(el('h3','En bref','simH'),ul);
  /* echanges */
  const L1=[['Biens que la France lui achète',v.bm,'bm'],['Biens que la France lui vend',v.bx,'bx'],['Services que la France lui achète',v.sm,'sm'],['Services que la France lui vend',v.sx,'sx'],['Revenus des entreprises françaises chez lui, rapatriés',v.rr,'rr'],['Revenus de ses entreprises en France, versés chez lui',v.rv,'rv']]
   .map(([l,x,k])=>[l,x==null?'non publié':md(x)+' Md€',libPer(M.per[k])]);
  fiche.append(el('h3','Ce qu’on s’échange chaque année','simH'),tableau(L1,['','Montant','Année']));
  /* avoirs */
  const L2=[['Entreprises françaises chez lui (investissements directs)',v.if,'if'],['Ses entreprises en France',v.ip,'ip'],['Titres de dette de ce pays détenus en France',v.tf,'tf'],['Titres de dette français détenus chez lui',v.tp,'tp'],['dont dette publique française',v.tpp,'tpp'],['Prêts et dépôts des banques situées en France chez lui',v.cf,'cf'],['Ce que les banques situées en France lui doivent',v.ef,'ef']]
   .map(([l,x,k])=>[l,x==null?'non publié':md(x)+' Md€',libPer(M.per[k])]);
  fiche.append(el('h3','Ce que chacun détient chez l’autre','simH'),tableau(L2,['','Encours','Date']));
  /* strategique */
  fiche.append(el('h3','Produits stratégiques qu’il nous fournit','simH'));
  if((v.fournit||[]).length){
   const L3=v.fournit.slice().sort((a,b)=>a.n-b.n).map(x=>[x.famille,nf(x.part*100,1)+' %',x.montant<1e8?nf(x.montant/1e6,0)+' M€':md(x.montant/1e6)+' Md€',nf(x.n,1)+' fois',x.n<S()?'difficile à remplacer':'remplaçable sur le papier']);
   fiche.append(tableau(L3,['Famille','Part de nos achats (2024)','Montant','Le reste du monde vend…','Lecture (seuil '+S()+')']));
  }else fiche.append(el('p','Aucune des familles stratégiques suivies (page Monde, onglet Dépendances) : il n’y fournit nulle part 10 % de nos achats.','agPetit'));
  /* sources */
  const det=el('details',null,'simHyp');det.append(el('summary','Sources, méthode et ce qui n’existe pas'));
  [...MESURES.filter(m=>v[m[0]]!=null).map(m=>m[3]+' : '+SOURCES[m[1]]+', '+libPer(M.per[m[0]])+(M.taux[m[0]]?', converti au cours moyen BCE de '+M.taux[m[0]].mois:'')),
   'Tailles : PIB '+fz.annee+' de la Banque mondiale (M8_CONJONCTURE_MONDE), au cours moyen de '+fz.annee+' ; calculé. « X fois plus » compare la part de l’échange dans le PIB de chacun.',
   'Produits stratégiques : familles suivies au module des dépendances (M8_DEPENDANCES_FAMILLES 2024) ; « le reste du monde vend N fois » = exportations mondiales sans ce pays (M8_OFFRE_MONDIALE 2023, un produit représentatif) divisées par ce que la France achète au pays ; calculé. Ce que vendent les autres est déjà acheté par leurs clients ; un fournisseur européen peut n’être qu’un point de passage.',
   'Ne s’additionnent pas : les titres détenus par les banques figurent aussi dans leurs prêts et dépôts.',
   'N’existent pas pays par pays : les échéances de remboursement, le type de détenteur (banque centrale, banque, assureur, fonds), sa nationalité ; le pays est celui où le titre est conservé. La dette publique française détenue n’est publiée que par 24 pays.',
   'Noms des pays : norme ISO 3166 (M5_CORRESPONDANCE_ISO).'
  ].forEach(t=>det.append(el('p',t,'agPetit')));
  fiche.append(det);
  if(!sansDefiler)fiche.scrollIntoView({behavior:'smooth'});
 }
 /* carte */
 const CARTES=[['vs','Solde des échanges avec le pays (Md€, + : la France vend plus)','MEUR'],['rc','Commerce : dépendance du pays rapportée à celle de la France (> 1 : le pays dépend plus)',''],['rf','Avoirs : exposition du pays rapportée à celle de la France (> 1 : le pays a plus à perdre)',''],['nd','Produits stratégiques difficiles à remplacer (nombre de familles)',''],['vp','Ce que la France lui achète (Md€ par an)','MEUR']];
 let carte=null;const choixC=el('select');CARTES.forEach(([k,l])=>{const o=el('option','Carte : '+l);o.value=k;choixC.append(o);});
 function dessinerCarte(){
  if(typeof composantCarte!=='function'||!window.FOND_MONDE)return;
  if(!carte){carteZone.append(el('h3','La carte','simH'),choixC);carte=composantCarte(carteZone,window.FOND_MONDE,'a2');const ex=carteZone.querySelector('.explore');if(ex)ex.style.display='none';choixC.onchange=dessinerCarte;}
  const [k,l,u]=CARTES.find(x=>x[0]===choixC.value);const vals={};
  for(const c in M.V){const v=M.V[c];let x=k==='nd'?difficiles(v).length:v[k];if(x==null||!isFinite(x))continue;if((k==='rc'||k==='rf')&&x>100)continue;if(k==='nd'&&!x)continue;vals[c]=Math.round(x*100)/100;}
  carte.dessiner(vals,u,l);
  carte.meta.textContent='Mêmes sources et dates que le tableau. Rapports au-delà de 100 non coloriés (le dénominateur est presque nul). Les micro-États sans contour sur le fond au 110e millionième ne figurent pas.';
 }
 vue.onchange=()=>{rendre();};cherche.oninput=rendre;seuil.onchange=()=>{rendre();dessinerCarte();if(courant)montrer(courant,true);};
 ancre.parentNode.insertBefore(sec,ancre);
 rendre();dessinerCarte();
 /* Lien profond (20/12/2026) : commerce.html#pays=CN ouvre la fiche du pays, depuis la page Dependances. */
 const lp=/[#&]pays=([A-Z]{2})\b/.exec(location.hash);if(lp&&M.V[lp[1]])montrer(lp[1]);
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

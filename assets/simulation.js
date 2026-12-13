'use strict';
/* SUIVI-ECO - outil de simulation, page simulation.html (entree Agent et simulation).
   Methode gravee au PLAN, chantier 4 (13/12/2026) : un scenario (combien, dans quoi,
   finance comment) et quatre reponses. Etape 1 ici : l'activite.
   Arithmetique sur les fichiers du depot seulement, lus avec la cle GitHub :
   - M2_TES_SYMETRIQUE_2022 : calcul de Leontief (achats en chaine entre produits) ;
   - M7_FBCF_ACTIFS_BRANCHES : ce que chaque branche achete quand elle investit ;
   - M2_EMPLOI_BRANCHES_A38 et M2_COMPTES_BRANCHES_A38 : emplois par million produit ;
   - M7_CAPITAL_FIXE_BRANCHES : capital net par euro produit.
   Aucun chiffre n'est ecrit dans ce code : tout est lu au depot. */
(function(){
const ANNEE='2022';
const F={
 tes:'ECO/series/M2_TES_SYMETRIQUE_2022.csv',
 tesCodes:'ECO/series/M2_TES_CODES.csv',
 emploi:'ECO/series/M2_EMPLOI_BRANCHES_A38_1949-2025.csv',
 comptes:'ECO/series/M2_COMPTES_BRANCHES_A38_1949-2025.csv',
 capital:'ECO/series/M7_CAPITAL_FIXE_BRANCHES.csv',
 fbcf:'ECO/series/M7_FBCF_ACTIFS_BRANCHES.csv',
 fbcfCodes:'ECO/series/M7_FBCF_ACTIFS_CODES.csv'
};
/* Groupes d'actifs et produits qui les composent (lecture de la colonne
   investissement du tableau entrees-sorties ; marges de commerce et de
   transport rangees avec les machines). Le poids de chaque produit dans son
   groupe est lu au tableau, pas ecrit ici. */
const GROUPES=[
 {actifs:['N111G','N112G'],lib:'Constructions',produits:['CPA_F','CPA_M71','CPA_M69_70','CPA_L68B']},
 {actifs:['N1131G'],lib:'Matériel de transport',produits:['CPA_C29','CPA_C30','CPA_G45']},
 {actifs:['N1132G'],lib:'Équipements informatiques et télécoms',produits:['CPA_C26','CPA_S95']},
 {actifs:['N11OG'],lib:'Autres machines et équipements',produits:['CPA_C33','CPA_C28','CPA_C25','CPA_C27','CPA_C31_32','CPA_C24','CPA_G46','CPA_G47','CPA_H49','CPA_H50','CPA_H51','CPA_H52']},
 {actifs:['N115G'],lib:'Plantations et cheptel',produits:['CPA_A01']},
 {actifs:['N117G'],lib:'Recherche, logiciels, œuvres',produits:['CPA_J62_63','CPA_M72','CPA_J58','CPA_J59_60','CPA_R90-92']}
];
/* Branches au niveau A38, codes d'Eurostat (capital, investissement) et de l'INSEE (emploi). */
const A38=[['A','AZ'],['B','BZ'],['C10-C12','CA'],['C13-C15','CB'],['C16-C18','CC'],['C19','CD'],['C20','CE'],['C21','CF'],['C22_C23','CG'],['C24_C25','CH'],['C26','CI'],['C27','CJ'],['C28','CK'],['C29_C30','CL'],['C31-C33','CM'],['D','DZ'],['E','EZ'],['F','FZ'],['G','GZ'],['H','HZ'],['I','IZ'],['J58-J60','JA'],['J61','JB'],['J62_J63','JC'],['K','KZ'],['L','LZ'],['M69-M71','MA'],['M72','MB'],['M73-M75','MC'],['N','NZ'],['O','OZ'],['P','PZ'],['Q86','QA'],['Q87_Q88','QB'],['R','RZ'],['S','SZ'],['T','TZ'],['U','UZ']];
function a38DuProduit(c){
 const m=/^CPA_([A-U])(\d{2})?/.exec(c);if(!m)return null;const s=m[1],d=m[2]?+m[2]:null;
 if('ABDFGHIKLNOPRSTU'.includes(s))return s+'Z';
 if(s==='C')return {10:'CA',13:'CB',16:'CC',17:'CC',18:'CC',19:'CD',20:'CE',21:'CF',22:'CG',23:'CG',24:'CH',25:'CH',26:'CI',27:'CJ',28:'CK',29:'CL',30:'CL',31:'CM',33:'CM'}[d]||null;
 if(s==='E')return 'EZ';
 if(s==='J')return {58:'JA',59:'JA',61:'JB',62:'JC'}[d]||null;
 if(s==='M')return {69:'MA',71:'MA',72:'MB',73:'MC',74:'MC'}[d]||null;
 if(s==='Q')return {86:'QA',87:'QB'}[d]||null;
 return null;
}

/* ---------- lecture ---------- */
function lireLong(txt){
 const L=txt.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#'));
 const cols=L.shift().split(';');
 return L.map(l=>{const v=l.split(';');const o={};cols.forEach((k,i)=>o[k]=v[i]);return o;});
}
function inverser(M){ /* Gauss-Jordan avec pivot partiel */
 const n=M.length,A=M.map((r,i)=>r.concat(Array.from({length:n},(_,j)=>i===j?1:0)));
 for(let c=0;c<n;c++){
  let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
  [A[c],A[p]]=[A[p],A[c]];const d=A[c][c];if(Math.abs(d)<1e-12)throw Error('matrice non inversible');
  for(let j=0;j<2*n;j++)A[c][j]/=d;
  for(let r=0;r<n;r++){if(r===c)continue;const f=A[r][c];if(f)for(let j=0;j<2*n;j++)A[r][j]-=f*A[c][j];}
 }
 return A.map(r=>r.slice(n));
}

/* ---------- modele ---------- */
function construire(T){
 const tes=lireLong(T.tes),V=new Map();const k=(g,i,j)=>g+'|'+i+'|'+j;
 const prod=new Set();
 for(const r of tes){V.set(k(r.grandeur,r.code,r.code2),+r.valeur);if(r.niveau==='A64')prod.add(r.code);if(r.niveau2==='A64')prod.add(r.code2);}
 const v=(g,i,j)=>V.get(k(g,i,j))||0;
 const P=[...prod].sort(),n=P.length;
 const x=P.map(j=>v('emplois_total','P1',j));
 const IA=P.map((i,a)=>P.map((j,b)=>(a===b?1:0)-(x[b]?v('emplois_production_interieure',i,j)/x[b]:0)));
 const L=inverser(IA);
 const coefVA=P.map((j,b)=>x[b]?v('emplois_total','B1G',j)/x[b]:0);
 const coefImp=P.map((j,b)=>x[b]?P.reduce((s,i)=>s+v('emplois_importations',i,j),0)/x[b]:0);
 const coefTax=P.map((j,b)=>x[b]?v('emplois_total','D21X31',j)/x[b]:0);
 const invTot=P.map(i=>v('emplois_total',i,'P51G')),invDom=P.map(i=>v('emplois_production_interieure',i,'P51G'));
 /* controle de Leontief : L x demande finale interieure = production */
 const fd=P.map(i=>v('emplois_production_interieure',i,'TFU'));
 let ecart=0;for(let a=0;a<n;a++){let s=0;for(let b=0;b<n;b++)s+=L[a][b]*fd[b];ecart=Math.max(ecart,Math.abs(s-x[a]));}
 const libP={};for(const r of lireLong(T.tesCodes))libP[r.code]=r.libelle;
 /* emploi et capital par branche A38 */
 const emp={},pro={},cap={};
 for(const r of lireLong(T.emploi))if(r.annee===ANNEE&&r.grandeur==='emploi_total_etp')emp[r.code]=+r.valeur;
 for(const r of lireLong(T.comptes))if(r.annee===ANNEE&&r.grandeur==='production'&&r.vue==='courant')pro[r.code]=+r.valeur;
 for(const r of lireLong(T.capital))if(r.annee===ANNEE&&r.code2==='N11N'&&r.vue==='courant')cap[r.code]=+r.valeur;
 const g38=P.map(a38DuProduit),x38={};P.forEach((p,b)=>{x38[g38[b]]=(x38[g38[b]]||0)+x[b];});
 const insee2eu={};for(const [e,i] of A38)insee2eu[i]=e;
 const coefEmp=P.map((p,b)=>{const g=g38[b];return pro[g]?emp[g]*1000/pro[g]:0;});
 const coefCap=P.map((p,b)=>{const g=g38[b];return x38[g]?(cap[insee2eu[g]]||0)/x38[g]:0;});
 /* investissement des branches par actif */
 const fb={},libB={};
 for(const r of lireLong(T.fbcf))if(r.annee===ANNEE)fb[r.code+'|'+r.code2]=+r.valeur;
 for(const r of lireLong(T.fbcfCodes))libB[r.code]=r.libelle;
 return {P,n,x,L,coefVA,coefImp,coefTax,coefEmp,coefCap,invTot,invDom,libP,fb,libB,ecart,g38};
}

/* Ce que la branche b achete pour 1 euro investi, produit par produit */
function panier(M,b){
 const tot=M.fb[b+'|N11G'];if(!tot)return null;
 const d=new Array(M.n).fill(0),parts=[];let couvert=0;
 for(const G of GROUPES){
  const part=G.actifs.reduce((s,a)=>s+(M.fb[b+'|'+a]||0),0)/tot;couvert+=part;
  const idx=G.produits.map(p=>M.P.indexOf(p)).filter(i=>i>=0);
  const poids=idx.reduce((s,i)=>s+M.invTot[i],0);
  if(part&&poids)for(const i of idx)d[i]+=part*M.invTot[i]/poids;
  parts.push([G.lib,part]);
 }
 return {d,parts,couvert};
}

function calculer(M,lignes){
 const d=new Array(M.n).fill(0);const paniers=[];
 for(const [b,meur] of lignes){const pa=panier(M,b);if(!pa)continue;paniers.push([b,meur,pa]);pa.d.forEach((w,i)=>{d[i]+=meur*w/pa.couvert;});}
 const dd=d.map((v,i)=>M.invTot[i]?v*M.invDom[i]/M.invTot[i]:v);
 const dx=M.L.map(r=>r.reduce((s,l,j)=>s+l*dd[j],0));
 const som=(c)=>dx.reduce((s,v,i)=>s+v*c[i],0);
 const R={demande:d.reduce((a,b)=>a+b,0),impDirect:d.reduce((a,b)=>a+b,0)-dd.reduce((a,b)=>a+b,0),
  production:dx.reduce((a,b)=>a+b,0),va:som(M.coefVA),impInter:som(M.coefImp),taxes:som(M.coefTax),
  emplois:som(M.coefEmp),capital:som(M.coefCap),dx,d,paniers};
 R.bouclage=R.demande-(R.va+R.impDirect+R.impInter+R.taxes);
 return R;
}

/* ---------- affichage ---------- */
const nf0=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}),nf1=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1,minimumFractionDigits:1});
const md=v=>nf1.format(v/1000)+' Md€';
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}
function carte(et,va,qd){const c=el('div',null,'stat');c.append(el('div',et,'et'));const r=el('div',null,'rang');r.append(el('span',va,'va'));c.append(r);if(qd)c.append(el('div',qd,'qd'));return c;}

function installer(M){
 const ancre=document.getElementById('zone');
 const sec=el('section',null,'panneau simPanneau');
 const tete=el('div',null,'pan-tete');const td=el('div');
 td.append(el('h2','Ton scénario : ce que l’investissement fait tourner'),el('p','Choisis les branches où investir et les montants. L’outil suit chaque euro à travers les achats des branches entre elles (tableau entrées-sorties 2022) et dit la production entraînée, ce qui part en importations, les emplois et le capital à installer. Étape 1 sur 4 : le déficit et la dette, le financement et les pays viendront ensuite.'));
 tete.append(td);sec.append(tete);
 const corps=el('div',null,'corps');sec.append(corps);
 const liste=el('div',null,'simLignes');corps.append(liste);
 const choix=A38.map(([e])=>e).filter(e=>M.fb[e+'|N11G']);
 function ligne(b,v){
  const l=el('div',null,'simLigne');const s=el('select');
  for(const c of choix){const o=el('option',(M.libB[c]||c)+' ('+c+')');o.value=c;s.append(o);}
  s.value=b;const i=el('input');i.type='number';i.min='0';i.step='0.5';i.value=v;i.setAttribute('aria-label','Milliards d’euros par an');
  const u=el('span','Md€ par an','agPetit');const x=el('button','Retirer','lienbtn');x.type='button';x.onclick=()=>{l.remove();};
  l.append(s,i,u,x);liste.append(l);
 }
 ligne('D',10);
 const barre=el('div',null,'agLigne');const aj=el('button','Ajouter une branche','lienbtn');aj.type='button';aj.onclick=()=>ligne('F',1);
 const go=el('button','Calculer','btnPlein');go.type='button';barre.append(go,aj);corps.append(barre);
 const out=el('div');corps.append(out);
 go.onclick=()=>{
  const L=[...liste.querySelectorAll('.simLigne')].map(l=>[l.querySelector('select').value,(+l.querySelector('input').value||0)*1000]).filter(z=>z[1]>0);
  out.replaceChildren();if(!L.length){out.append(el('p','Indique au moins un montant.','agPetit'));return;}
  const R=calculer(M,L);afficher(M,R,out);
 };
 ancre.parentNode.insertBefore(sec,ancre);
 go.onclick();
}

function afficher(M,R,out){
 const st=el('section',null,'stats');
 st.append(carte('Investi par an',md(R.demande),'Achats des branches choisies, répartis selon ce qu’elles investissent d’habitude'),
  carte('Production entraînée en France',md(R.production),'Production de toutes les branches, achats en chaîne compris'),
  carte('Valeur ajoutée créée',md(R.va),'La part qui fait le PIB : salaires, profits, impôts sur la production'),
  carte('Emplois mobilisés',nf0.format(R.emplois)+' ETP','Équivalents temps plein pendant un an, au rapport emploi / production de 2022'),
  carte('Importations',md(R.impDirect+R.impInter),'Dont '+md(R.impDirect)+' achetées directement à l’étranger, '+md(R.impInter)+' dans les achats en chaîne'),
  carte('Capital à installer',md(R.capital),'Si la production entraînée devait durer : capital net, au rapport capital / production de 2022'));
 out.append(st);
 /* ce qui est achete */
 const h1=el('h3','Ce que l’investissement achète','simH');out.append(h1);
 for(const [b,meur,pa] of R.paniers){
  out.append(el('p',(M.libB[b]||b)+' - '+md(meur)+' par an : '+pa.parts.filter(z=>z[1]>0.0005).map(z=>z[0].toLowerCase()+' '+nf0.format(z[1]*100)+' %').join(', ')+'.','agPetit'));
 }
 /* branches qui tournent */
 const h2=el('h3','Les branches qui produisent, en France','simH');out.append(h2);
 const tab=el('table',null,'simTab');const th=el('tr');['Produit','Production entraînée','Emplois (ETP)','dont commandé directement'].forEach(t=>th.append(el('th',t)));tab.append(th);
 const ord=R.dx.map((v,i)=>i).sort((a,b)=>R.dx[b]-R.dx[a]).slice(0,12);
 for(const i of ord){const tr=el('tr');tr.append(el('td',M.libP[M.P[i]]||M.P[i]),el('td',md(R.dx[i])),el('td',nf0.format(R.dx[i]*M.coefEmp[i])),el('td',md(R.d[i]*(M.invTot[i]?M.invDom[i]/M.invTot[i]:1))));tab.append(tr);}
 out.append(tab);
 /* hypotheses */
 const det=el('details',null,'simHyp');det.append(el('summary','Hypothèses, contrôles et sources'));
 [
  'Calcul de Leontief sur le tableau entrées-sorties symétrique 2022 d’Eurostat (M2_TES_SYMETRIQUE_2022) : les proportions d’achats entre produits sont figées à 2022, sans effet sur les prix ni plafond de capacité. Contrôle à l’ouverture : le calcul retrouve la production de 2022 à '+nf1.format(M.ecart)+' million d’euros près.',
  'Ce qu’une branche achète quand elle investit : sa répartition par actif en 2022 (M7_FBCF_ACTIFS_BRANCHES, Eurostat), puis, dans chaque actif, les produits dans les proportions de l’investissement national de 2022 (tableau entrées-sorties). La part produite en France de chaque produit est celle de 2022.',
  'Emplois : emploi total en équivalents temps plein de 2022 par million d’euros produit, branche par branche (INSEE, M2_EMPLOI et M2_COMPTES_BRANCHES_A38). Capital : stock net de 2022 par euro produit (Eurostat, M7_CAPITAL_FIXE_BRANCHES).',
  'Pas d’effet de comportement : ni la consommation des salaires versés, ni les prix, ni l’éviction d’autres investissements. Les montants sont en euros de 2022.',
  'Bouclage : valeur ajoutée + importations + impôts nets sur les produits = montant investi, écart '+nf1.format(Math.abs(R.bouclage))+' million d’euros.'
 ].forEach(t=>det.append(el('p',t,'agPetit')));
 out.append(det);
}

/* ---------- demarrage ---------- */
async function demarrer(){
 const ancre=document.getElementById('zone');if(!ancre)return;
 const att=el('p','Lecture du tableau entrées-sorties et des comptes de branches…','agPetit');ancre.parentNode.insertBefore(att,ancre);
 try{
  const cles=Object.keys(F),txt=await Promise.all(cles.map(c=>ghTexte(F[c])));const T={};cles.forEach((c,i)=>T[c]=txt[i]);
  const M=construire(T);att.remove();installer(M);
 }catch(e){att.textContent='Lecture impossible : '+e.message;}
}
if(typeof module!=='undefined')module.exports={construire,calculer,panier,a38DuProduit};
else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',demarrer);else demarrer();
})();

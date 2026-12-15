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
 fbcfCodes:'ECO/series/M7_FBCF_ACTIFS_CODES.csv',
 apu:'ECO/series/M6_COMPTE_APU_1949-2025.csv',
 pib:'ECO/series/M1_PIB_FRANCE_1949-2025.csv',
 detenteurs:'ECO/series/M7_DETTE_DETENTEURS_1995-2025.csv',
 taux:'ECO/series/M8_TAUX_SOUVERAINS_MENSUEL.csv',
 placements:'ECO/series/M7_PLACEMENTS_MENAGES_TRIM_1996-2026.csv',
 menages:'ECO/series/M4_COMPTE_MENAGES_1949-2024.csv'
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
 /* Effet induit (audit du 14/12/2026) : salaires par euro produit, et panier de
    consommation des menages du tableau 2022 (part produite en France comprise). */
 const coefW=P.map((j,b)=>x[b]?v('emplois_total','D1',j)/x[b]:0);
 const conTot=P.map(i=>v('emplois_total',i,'P3_S14')),conDom=P.map(i=>v('emplois_production_interieure',i,'P3_S14'));
 /* controle de Leontief : L x demande finale interieure = production */
 const fd=P.map(i=>v('emplois_production_interieure',i,'TFU'));
 let ecart=0;for(let a=0;a<n;a++){let s=0;for(let b=0;b<n;b++)s+=L[a][b]*fd[b];ecart=Math.max(ecart,Math.abs(s-x[a]));}
 const libP={};for(const r of lireLong(T.tesCodes))libP[r.code]=r.libelle;
 /* emploi et capital par branche A38 */
 const emp={},pro={},cap={};
 for(const r of lireLong(T.emploi))if(r.annee===ANNEE&&r.grandeur==='emploi_total_etp')emp[r.code]=+r.valeur;
 const vaB={};
 for(const r of lireLong(T.comptes))if(r.annee===ANNEE&&r.vue==='courant'){if(r.grandeur==='production')pro[r.code]=+r.valeur;if(r.grandeur==='valeur_ajoutee')vaB[r.code]=+r.valeur;}
 for(const r of lireLong(T.capital))if(r.annee===ANNEE&&r.code2==='N11N'&&r.vue==='courant')cap[r.code]=+r.valeur;
 const g38=P.map(a38DuProduit),x38={};P.forEach((p,b)=>{x38[g38[b]]=(x38[g38[b]]||0)+x[b];});
 const insee2eu={};for(const [e,i] of A38)insee2eu[i]=e;
 const coefEmp=P.map((p,b)=>{const g=g38[b];return pro[g]?emp[g]*1000/pro[g]:0;});
 const coefCap=P.map((p,b)=>{const g=g38[b];return x38[g]?(cap[insee2eu[g]]||0)/x38[g]:0;});
 /* investissement des branches par actif */
 const fb={},libB={};
 for(const r of lireLong(T.fbcf))if(r.annee===ANNEE)fb[r.code+'|'+r.code2]=+r.valeur;
 for(const r of lireLong(T.fbcfCodes))libB[r.code]=r.libelle;
 /* valeur ajoutee par euro de capital net, branche par branche : ce que rapportent des installations
    nouvelles si elles produisent comme le capital existant de leur branche */
 const rendement={};for(const [e,i] of A38)if(cap[e]&&vaB[i])rendement[e]=vaB[i]/cap[e];
 /* Part d'un euro de revenu primaire des menages qui finit en consommation, derniere annee du compte */
 let anC='',cons=0,prim=0;
 for(const r of lireLong(T.menages))if(r.vue==='courant'&&r.grandeur==='revenu_primaire_brut'&&r.annee>anC){anC=r.annee;}
 for(const r of lireLong(T.menages))if(r.annee===anC&&r.vue==='courant'){if(r.grandeur==='depense_consommation_finale')cons=+r.valeur;if(r.grandeur==='revenu_primaire_brut')prim=+r.valeur;}
 const propension={c:prim?cons/prim:0,annee:anC};
 return {P,n,x,L,coefVA,coefImp,coefTax,coefEmp,coefCap,invTot,invDom,libP,fb,libB,ecart,g38,rendement,coefW,conTot,conDom,propension,finances:finances(T),epargne:epargne(T)};
}

/* Point de depart des finances publiques : derniere annee commune aux fichiers */
function finances(T){
 const apu={},pib={},det={};
 for(const r of lireLong(T.apu))if(r.code==='S13'&&r.vue==='courant')(apu[r.annee]=apu[r.annee]||{})[r.grandeur]=+r.valeur;
 for(const r of lireLong(T.pib))if(r.pib_courant_MEUR)pib[r.annee]=+r.pib_courant_MEUR;
 const ech={};
 for(const r of lireLong(T.detenteurs)){if(r.grandeur==='dette_detenue_valeur_nominale')(det[r.annee]=det[r.annee]||{})[r.code]=+r.valeur;if(r.grandeur==='dette_echeance_residuelle_1_an_au_plus'&&r.code==='TOT')ech[r.annee]=+r.valeur;}
 const an=Object.keys(apu).filter(a=>pib[a]&&det[a]&&det[a].TOT&&apu[a].interets_verses).sort().pop();
 const A=apu[an];
 const prel=(A.impots_production_importation_recus||0)+(A.impots_courants_revenu_patrimoine_recus||0)+(A.cotisations_sociales_recues||0);
 let tx=null,txPer='';for(const r of lireLong(T.taux))if(r.code==='FR'&&r.grandeur==='taux_souverain_10_ans'){const k=r.annee+'-'+r.periode;if(k>txPer){txPer=k;tx=+r.valeur;}}
 const mois=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 const m=/^(\d{4})-M(\d{2})$/.exec(txPer);
 return {annee:an,pib:pib[an],dette:det[an].TOT,etranger:det[an].S2||0,tauxPrel:prel/pib[an],deficit:-(A.capacite_besoin_financement||0),
  interets:A.interets_verses,tauxMoyen:A.interets_verses/det[an].TOT,tauxMarche:tx/100,periodeTaux:m?mois[+m[2]-1]+' '+m[1]:txPer,
  echeance1an:ech[an]||null,bdf:det[an].S121||null};
}

/* Epargne des menages : encours du dernier trimestre et epargne financiere de la derniere annee */
const PLACEMENTS=[['placements_a_vue_livrets','Livrets (A, LDDS, LEP, ordinaires…)'],['assurance_vie','Assurance-vie'],['depots_a_vue','Dépôts à vue'],['placements_a_echeance','Placements à échéance'],['epargne_logement','Épargne-logement'],['actions_et_parts_de_fonds','Actions et parts de fonds']];
function epargne(T){
 const enc={};let per='';
 for(const r of lireLong(T.placements)){const k=r.annee+'-'+r.periode;if(k>per)per=k;}
 for(const r of lireLong(T.placements))if(r.annee+'-'+r.periode===per)enc[r.grandeur]=+r.valeur;
 let an='',capa=0,brute=0;
 for(const r of lireLong(T.menages))if(r.vue==='courant'&&r.grandeur==='capacite_besoin_financement'&&r.annee>an){an=r.annee;capa=+r.valeur;}
 for(const r of lireLong(T.menages))if(r.annee===an&&r.vue==='courant'&&r.grandeur==='epargne_brute')brute=+r.valeur;
 return {encours:enc,periode:per.replace('-',' '),annee:an,capacite:capa,brute};
}

/* Etape 2 : deficit et dette, annee par annee, a partir de la derniere annee connue */
function calculer2(M,R,lignes,o){
 const Fi=M.finances,N=o.duree,H=N+5,I=R.demande;
 const mo=o.monetaire||0,pE=(o.marches+o.epargne+mo)/100,pM=pE?o.marches/(o.marches+o.epargne+mo):1,pMo=pE?mo/(o.marches+o.epargne+mo):0;
 const vaOp=lignes.reduce((s,[b,v])=>s+v*(M.rendement[b]||0),0); /* VA d'exploitation par an et par annee d'investissement */
 let dD=0,dMo=0;const ans=[];
 for(let t=1;t<=H;t++){
  const chantier=t<=N?R.va:0;
  const expl=o.continue?vaOp*Math.min(t-1,N):0; /* les installations des annees deja finies produisent */
  const va=chantier+expl;
  /* La part payee par la Banque de France ne porte pas d'interet net : ceux-ci lui
     seraient verses et reviendraient a l'Etat par ses benefices (hypothese affichee). */
  const depense=t<=N?I*pE:0,recettes=Fi.tauxPrel*va,interets=o.taux/100*(dD-dMo);
  const deficit=depense-recettes+interets;dD+=deficit;dMo+=(t<=N?I*pE*pMo:0);
  const pib=Fi.pib+va;
  ans.push({t,depense,recettes,interets,deficit,dD,dMo,pib,ratio:(Fi.dette+dD)/pib,va});
 }
 const etr=(Fi.etranger+(dD-dMo)*pM/(1-pMo||1)*Fi.etranger/Fi.dette)/(Fi.dette+dD);
 return {ans,N,etr,vaOp,pMo};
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
 R.induit=induit(M,dx);
 return R;
}
/* Effet induit : les salaires verses se depensent, cette depense fait produire,
   qui verse des salaires, et ainsi de suite, jusqu'a extinction. Option, jamais
   comptee sans que l'utilisateur coche la case. */
function induit(M,dx0){
 const c=M.propension.c,tot=M.conTot.reduce((a,b)=>a+b,0);if(!c||!tot)return null;
 let dx=dx0,acc={va:0,production:0,emplois:0,imports:0,taxes:0,salaires:0,demande:0,tours:0};
 for(let k=0;k<60;k++){
  const W=dx.reduce((s,v,i)=>s+v*M.coefW[i],0);
  const C=c*W;if(C<1e-6)break;
  const d=M.conTot.map(v=>C*v/tot),dd=d.map((v,i)=>M.conTot[i]?v*M.conDom[i]/M.conTot[i]:0);
  const nx=M.L.map(r=>r.reduce((s,l,j)=>s+l*dd[j],0));
  const som=cc=>nx.reduce((s,v,i)=>s+v*cc[i],0);
  acc.demande+=C;acc.production+=nx.reduce((a,b)=>a+b,0);acc.va+=som(M.coefVA);acc.emplois+=som(M.coefEmp);
  acc.imports+=d.reduce((a,b)=>a+b,0)-dd.reduce((a,b)=>a+b,0)+som(M.coefImp);acc.taxes+=som(M.coefTax);acc.salaires+=W;acc.tours=k+1;
  dx=nx;
 }
 return acc;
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
 td.append(el('h2','Ton scénario : ce que l’investissement fait tourner'),el('p','Choisis les branches où investir et les montants. L’outil suit chaque euro à travers les achats des branches entre elles (tableau entrées-sorties 2022) et dit la production entraînée, ce qui part en importations, les emplois et le capital à installer. Étape 1 sur 4 ; en dessous : le déficit et la dette, le financement par l’épargne, les pays, puis les tensions et accords.'));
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
 const lInd=el('label',null,'case');const cInd=el('input');cInd.type='checkbox';lInd.append(cInd,document.createTextNode(' Compter aussi l’effet des salaires dépensés (effet induit) dans les étapes suivantes'));corps.append(lInd);
 cInd.addEventListener('change',()=>go.onclick());
 const out=el('div');corps.append(out);
 /* etape 2 */
 const sec2=el('section',null,'panneau simPanneau');
 const t2=el('div',null,'pan-tete');const d2=el('div');
 d2.append(el('h2','Étape 2 : le déficit et la dette publics'),el('p','Le même scénario, payé par l’État : ce qu’il ajoute au déficit chaque année, une fois déduits les impôts et cotisations que rapporte l’activité créée, et ce qu’il laisse en dette. Point de départ : '+M.finances.annee+', le reste de l’économie supposé figé.'));
 t2.append(d2);sec2.append(t2);const c2=el('div',null,'corps');sec2.append(c2);
 const reg=el('div',null,'simReglages');c2.append(reg);
 const champ=(lib,val,min,max,pas,suf)=>{const l=el('label',null,'simChamp');l.append(el('span',lib));const i=el('input');i.type='number';i.min=min;i.max=max;i.step=pas;i.value=val;l.append(i);if(suf)l.append(el('span',suf,'agPetit'));reg.append(l);return i;};
 const iDur=champ('Durée de l’investissement',5,1,15,1,'ans');
 const iMar=champ('Payé par l’emprunt sur les marchés',100,0,100,5,'%');
 const iEpa=champ('Payé par l’épargne des Français (emprunt placé en France)',0,0,100,5,'%');
 const iImp=champ('Payé par un impôt nouveau',0,0,100,5,'%');
 const iMon=champ('Payé par la Banque de France (crédit nouveau, interdit par le traité)',0,0,100,5,'%');
 const iTx=champ('Taux d’intérêt de la dette nouvelle',(Math.round(M.finances.tauxMarche*10000)/100),0,15,0.05,'% (taux à 10 ans, '+M.finances.periodeTaux+')');
 const lc=el('label',null,'case');const cC=el('input');cC.type='checkbox';lc.append(cC,document.createTextNode(' Après chaque année de chantier, les installations produisent et rapportent des impôts'));reg.append(lc);
 const out2=el('div');c2.append(out2);
 let L=[],R=null;
 function etape2(){
  out2.replaceChildren();if(!R)return;
  const m=+iMar.value||0,e=+iEpa.value||0,im=+iImp.value||0,mo=+iMon.value||0;
  if(Math.abs(m+e+im+mo-100)>0.01){out2.append(el('p','Les quatre parts de financement doivent faire 100 % (ici '+nf0.format(m+e+im+mo)+' %).','agPetit'));return;}
  afficher2(M,calculer2(M,R,L,{duree:Math.max(1,Math.min(15,Math.round(+iDur.value||1))),marches:m,epargne:e,monetaire:mo,taux:+iTx.value||0,continue:cC.checked}),out2,cC.checked);
 }
 [iDur,iMar,iEpa,iImp,iMon,iTx,cC].forEach(i=>i.addEventListener('change',etape2));
 /* etape 3 */
 const E=M.epargne;
 const sec3=el('section',null,'panneau simPanneau');
 const t3=el('div',null,'pan-tete');const d3=el('div');
 d3.append(el('h2','Étape 3 : le financement par l’épargne des Français'),el('p','Combien on mobilise en réorientant une part de ce que les ménages ont déjà placé (une fois, étalé sur la durée du chantier) et une part de ce qu’ils épargnent chaque année. Encours au '+E.periode+' (Banque de France), épargne financière de '+E.annee+' (INSEE).'));
 t3.append(d3);sec3.append(t3);const c3=el('div',null,'corps');sec3.append(c3);
 const reg3=el('div',null,'simReglages');c3.append(reg3);
 const parts={};
 for(const [g,lib] of PLACEMENTS){if(!E.encours[g])continue;const l=el('label',null,'simChamp');l.append(el('span',lib+' : '+md(E.encours[g])+' placés'));const i=el('input');i.type='number';i.min=0;i.max=100;i.step=0.5;i.value=0;l.append(i,el('span','% réorienté','agPetit'));reg3.append(l);parts[g]=i;}
 const lf=el('label',null,'simChamp');lf.append(el('span','Épargne financière nouvelle de chaque année : '+md(E.capacite)+' en '+E.annee));const iF=el('input');iF.type='number';iF.min=0;iF.max=100;iF.step=1;iF.value=0;lf.append(iF,el('span','% réorienté','agPetit'));reg3.append(lf);
 const out3=el('div');c3.append(out3);
 function etape3(){
  out3.replaceChildren();if(!R)return;
  const N=Math.max(1,Math.min(15,Math.round(+iDur.value||1)));
  let stock=0;for(const g in parts)stock+=(+parts[g].value||0)/100*E.encours[g];
  const flux=(+iF.value||0)/100*E.capacite,parAn=stock/N+flux,besoin=R.demande,couv=besoin?parAn/besoin:0;
  const st=el('section',null,'stats');
  st.append(carte('Besoin par an',md(besoin),'Le scénario de l’étape 1, pendant '+N+' an'+(N>1?'s':'')),
   carte('Mobilisé par an',md(parAn),md(stock)+' de placements réorientés, étalés sur '+N+' an'+(N>1?'s':'')+', et '+md(flux)+' d’épargne nouvelle chaque année'),
   carte('Part du besoin couverte',nf0.format(Math.min(couv,9.99)*100)+' %',couv>=1?'L’épargne réorientée suffit':'Reste '+md(besoin-parAn)+' par an à trouver par l’emprunt sur les marchés ou l’impôt'));
  out3.append(st);
  const repere=el('p','Repère : 1 % des livrets représente '+md((E.encours.placements_a_vue_livrets||0)/100)+', 1 % de l’assurance-vie '+md((E.encours.assurance_vie||0)/100)+', 1 % de l’épargne financière d’une année '+md(E.capacite/100)+'.','agPetit');out3.append(repere);
  const b=el('button','Reporter cette part dans l’étape 2','lienbtn');b.type='button';
  b.onclick=()=>{const e=Math.min(100,Math.round(couv*100)),im=Math.min(+iImp.value||0,100-e),mo=Math.min(+iMon.value||0,100-e-im);iEpa.value=e;iImp.value=im;iMon.value=mo;iMar.value=100-e-im-mo;etape2();sec2.scrollIntoView({behavior:'smooth'});};
  out3.append(b);
  const det=el('details',null,'simHyp');det.append(el('summary','Hypothèses et sources de l’étape 3'));
  ['Encours : actifs financiers des ménages au '+E.periode+', valeur de marché (M7_PLACEMENTS_MENAGES_TRIM, Banque de France). Le détail par livret réglementé et la part centralisée à la Caisse des dépôts manquent encore au dépôt (clé Banque de France).',
   'Épargne financière nouvelle : capacité de financement des ménages en '+E.annee+' (M4_COMPTE_MENAGES, INSEE), sur une épargne brute de '+md(E.brute)+'.',
   'Réorienter ne crée pas d’argent : ces sommes financent déjà autre chose (logement social pour une part des livrets, crédits des banques pour les dépôts, entreprises et État pour l’assurance-vie). L’outil compte les montants, pas les effets de ce déplacement sur les banques et les assureurs.',
   'Le bouton reporte la part couverte dans l’étape 2, comme dette placée auprès des Français : la part détenue à l’étranger baisse d’autant.'
  ].forEach(t=>det.append(el('p',t,'agPetit')));
  out3.append(det);
 }
 [iF,...Object.values(parts),iDur].forEach(i=>i.addEventListener('change',etape3));
 go.onclick=()=>{
  L=[...liste.querySelectorAll('.simLigne')].map(l=>[l.querySelector('select').value,(+l.querySelector('input').value||0)*1000]).filter(z=>z[1]>0);
  out.replaceChildren();R=null;if(!L.length){out.append(el('p','Indique au moins un montant.','agPetit'));etape2();etape3();return;}
  R=calculer(M,L);
  if(cInd.checked&&R.induit){const I=R.induit;R.sansInduit={va:R.va,production:R.production,emplois:R.emplois};R.va+=I.va;R.production+=I.production;R.emplois+=I.emplois;R.impInter+=I.imports;R.taxes+=I.taxes;R.avecInduit=true;}
  afficher(M,R,out);etape2();etape3();
  M.etat={R,L,N:()=>Math.max(1,Math.min(15,Math.round(+iDur.value||1)))};(M.ecoutes||[]).forEach(f=>f());
 };
 ancre.parentNode.insertBefore(sec,ancre);
 ancre.parentNode.insertBefore(sec2,ancre);
 ancre.parentNode.insertBefore(sec3,ancre);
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
 if(R.induit){
  const I=R.induit;
  out.append(el('p',(R.avecInduit?'Effet induit COMPRIS dans les chiffres ci-dessus et dans les étapes suivantes : ':'Effet induit, NON compris ci-dessus (coche la case pour l’inclure) : ')+
   'les salaires versés ('+md(I.salaires)+' sur l’ensemble des tours) se dépensent ; cette consommation ajoute '+md(I.va)+' de valeur ajoutée, '+md(I.production)+' de production et '+nf0.format(I.emplois)+' emplois, dont '+md(I.imports)+' partent en importations. Hypothèse : chaque euro de salaire brut finit en consommation à hauteur de '+nf0.format(M.propension.c*100)+' centimes, rapport de la consommation des ménages à leur revenu primaire en '+M.propension.annee+' (M4_COMPTE_MENAGES), dépensés comme le panier des ménages de 2022.','agPetit'));
 }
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
  'Effet induit : en option (case à cocher). Sans la case, l’outil ne compte que les achats en chaîne entre branches et sous-estime donc l’activité. Avec, il ajoute la consommation des salaires versés, tour après tour. Jamais compté : les prix, l’éviction d’autres investissements, les plafonds de capacité. Les montants sont en euros de 2022.',
  'Bouclage : valeur ajoutée + importations + impôts nets sur les produits = montant investi, écart '+nf1.format(Math.abs(R.bouclage))+' million d’euros.'
 ].forEach(t=>det.append(el('p',t,'agPetit')));
 out.append(det);
}

function afficher2(M,S,out,continue_){
 const Fi=M.finances,a=S.ans,fin=a[S.N-1],der=a[a.length-1];
 const pt=v=>nf1.format(v*100);
 const moy=a.slice(0,S.N).reduce((s,x)=>s+x.deficit/x.pib,0)/S.N;
 const st=el('section',null,'stats');
 st.append(carte('Déficit en plus, pendant le chantier',pt(moy)+' pt de PIB','Moyenne par an, intérêts compris ; déficit de '+Fi.annee+' : '+pt(Fi.deficit/Fi.pib)+' % du PIB'),
  carte('Dette en plus, fin du chantier',md(fin.dD),'Après '+S.N+' an'+(S.N>1?'s':'')+' ; '+md(der.dD)+' cinq ans plus tard'),
  carte('Dette publique / PIB',pt(fin.ratio)+' %','Contre '+pt(Fi.dette/Fi.pib)+' % en '+Fi.annee+' ; '+pt(der.ratio)+' % cinq ans après le chantier'),
  carte('Dette détenue à l’étranger',pt(S.etr)+' %','Contre '+pt(Fi.etranger/Fi.dette)+' % en '+Fi.annee+', cinq ans après le chantier'));
 out.append(st);
 const tab=el('table',null,'simTab');const th=el('tr');['Année','Dépense payée par l’État','Impôts rapportés','Intérêts','Déficit en plus','en pt de PIB','Dette en plus','Dette / PIB'].forEach(t=>th.append(el('th',t)));tab.append(th);
 for(const x of a){const tr=el('tr');tr.append(el('td','An '+x.t+(x.t===S.N?' (fin du chantier)':'')),el('td',md(x.depense)),el('td',md(x.recettes)),el('td',md(x.interets)),el('td',md(x.deficit)),el('td',pt(x.deficit/x.pib)),el('td',md(x.dD)),el('td',pt(x.ratio)+' %'));tab.append(tr);}
 out.append(tab);
 const det=el('details',null,'simHyp');det.append(el('summary','Hypothèses et sources de l’étape 2'));
 [
  'Point de départ '+Fi.annee+' : dette publique '+md(Fi.dette)+' (M7_DETTE_DETENTEURS, BCE), PIB '+md(Fi.pib)+' (M1_PIB_FRANCE, INSEE). Le reste de l’économie est figé : seul l’effet du scénario est compté.',
  'Impôts rapportés : valeur ajoutée créée × '+pt(Fi.tauxPrel)+' %, rapport des impôts et cotisations reçus par les administrations au PIB en '+Fi.annee+' (M6_COMPTE_APU, INSEE ; calculé). Un impôt nouveau est supposé sans effet sur l’activité.',
  'Intérêts : dette nouvelle de l’année précédente × le taux choisi. Par défaut, le taux de l’État à 10 ans de '+Fi.periodeTaux+' (M8_TAUX_SOUVERAINS_MENSUEL) ; le taux moyen payé sur toute la dette en '+Fi.annee+' est de '+pt(Fi.tauxMoyen)+' % (intérêts versés / dette ; calculé).',
  continue_?'Installations en service : chaque année de chantier finie produit ensuite, chaque année, la valeur ajoutée que rapporte un euro de capital net dans sa branche en 2022 (valeur ajoutée INSEE / capital net Eurostat), soit '+md(S.vaOp)+' par année d’investissement, sans usure ni montée en charge.':'Après le chantier, l’activité s’arrête : seuls les intérêts continuent. Coche la case pour compter la production des installations.',
  'Détenteurs : la dette placée sur les marchés est détenue à l’étranger dans la même proportion qu’aujourd’hui ; celle placée auprès de l’épargne des Français, et celle prise par la Banque de France, est détenue en France.',
  S.pMo?'Banque de France : '+md(fin.dMo)+' de dette à la fin du chantier. C’est un crédit nouveau, qui crée la monnaie au lieu de mobiliser une épargne existante : l’investissement précède alors l’épargne. Les intérêts qu’elle recevrait reviendraient pour l’essentiel à l’État par ses bénéfices : l’outil les compte à zéro (hypothèse). L’article 123 du traité sur le fonctionnement de l’Union européenne l’interdit aujourd’hui ; l’outil ne chiffre ni l’inflation ni le change qui pourraient en résulter (voir l’étude sur les paiements en cas de rupture).':'Banque de France : part nulle. Ce mode de paiement (crédit nouveau, qui crée la monnaie) est interdit aujourd’hui par l’article 123 du traité ; il est proposé pour comparer.'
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
  etapesPays(M);
 }catch(e){att.textContent='Lecture impossible : '+e.message;}
}

/* ---------- etape 4 et tensions et accords : donnees pays de la matrice (matrice.js) ---------- */
async function etapesPays(M){
 const ancre=document.getElementById('zone');
 if(!window.MatriceEco){return;}
 const att=el('p','Lecture des liens avec chaque pays…','agPetit');ancre.parentNode.insertBefore(att,ancre);
 let MV;
 try{const Fm=window.MatriceEco.F,ks=Object.keys(Fm),tx=await Promise.all(ks.map(k=>ghTexte(Fm[k])));const T={};ks.forEach((k,i)=>T[k]=tx[i]);MV=window.MatriceEco.construire(T);}
 catch(e){att.textContent='Lecture des données pays impossible : '+e.message;return;}
 att.remove();
 const V=MV.V,pays=Object.keys(V);
 /* etape 4 */
 const sec4=el('section',null,'panneau simPanneau');
 const t4=el('div',null,'pan-tete');const d4=el('div');d4.append(el('h2','Étape 4 : les pays d’où viennent les importations du scénario'),el('p','Les importations de l’étape 1 (achats directs à l’étranger et achats en chaîne) réparties entre pays selon la part de chacun dans les achats de biens de la France en '+MV.per.bm+'.'));
 t4.append(d4);sec4.append(t4);const c4=el('div',null,'corps');sec4.append(c4);
 function etape4(){
  c4.replaceChildren();const R=M.etat&&M.etat.R;if(!R)return;
  const imp=R.impDirect+R.impInter;const tot=pays.reduce((a,c)=>a+(V[c].bm||0),0);
  const ord=pays.filter(c=>V[c].bm).sort((a,b)=>V[b].bm-V[a].bm).slice(0,15);
  c4.append(el('p','Importations du scénario : '+md(imp)+' par an, dont '+md(R.impDirect)+' achetées directement et '+md(R.impInter)+' dans les achats en chaîne.','agPetit'));
  const tab=el('table',null,'simTab');const th=el('tr');['Pays','Part des achats de biens','Importations du scénario par an','Fournisseur difficile à remplacer (seuil 10)','Rapport commercial'].forEach(t=>th.append(el('th',t)));tab.append(th);
  for(const c of ord){const v=V[c],tr=el('tr');const dif=(v.fournit||[]).filter(x=>x.n<10).map(x=>x.famille).join(', ');
   tr.append(el('td',MV.lib[c]),el('td',nf1.format(v.bm/tot*100)+' %'),el('td',md(imp*v.bm/tot)),el('td',dif||'—','agPetit'),el('td',v.rc==null?'—':nf1.format(v.rc)));tab.append(tr);}
  c4.append(tab);
  const det=el('details',null,'simHyp');det.append(el('summary','Hypothèses de l’étape 4'));
  ['APPROXIMATION : chaque produit importé est réparti comme l’ensemble des achats de biens de la France (M5_ECHANGES_PAYS, Eurostat). Les machines ne viennent pas des mêmes pays que le pétrole : l’affinage par produit demande la correspondance entre produits du tableau entrées-sorties et nomenclature douanière, pas encore au dépôt.',
   'Les services importés sont répartis de la même façon, faute de détail par pays et par service.',
   'La fiche de chaque pays, page Échanges et pays, donne le détail de ce qui nous lie.'].forEach(t=>det.append(el('p',t,'agPetit')));
  c4.append(det);
 }
 /* tensions et accords */
 const Fi=M.finances,E=M.epargne;
 const sec5=el('section',null,'panneau simPanneau');
 const t5=el('div',null,'pan-tete');const d5=el('div');d5.append(el('h2','Tensions et accords : chiffrer une rupture ou une négociation'),el('p','Quatre situations, chiffrées sur un trimestre ou un an avec les données du dépôt. Ce sont des ordres de grandeur sous hypothèses affichées ; les accords supposent le consentement des parties, qui n’est jamais acquis.'));
 t5.append(d5);sec5.append(t5);const c5=el('div',null,'corps');sec5.append(c5);
 const reg=el('div',null,'simReglages');c5.append(reg);
 const lh=el('label',null,'simChamp');lh.append(el('span','Horizon'));const sh=el('select');[['0.25','Un trimestre'],['1','Un an']].forEach(([v,l])=>{const o=el('option',l);o.value=v;sh.append(o);});sh.value='1';lh.append(sh);reg.append(lh);
 const champ=(lib,val,suf)=>{const l=el('label',null,'simChamp');l.append(el('span',lib));const i=el('input');i.type='number';i.min=0;i.max=100;i.step=5;i.value=val;l.append(i);if(suf)l.append(el('span',suf,'agPetit'));reg.append(l);return i;};
 const iEpa=champ('Part de l’épargne financière nouvelle des ménages prêtée à l’État hors marché',0,'%');
 const iRen=champ('Part de la dette arrivant à échéance que ses détenteurs résidents renouvellent',0,'%');
 const lp=el('label',null,'simChamp');lp.append(el('span','Pays pour la compensation et l’échange de titres'));const sp=el('select');
 pays.filter(c=>(V[c].bm||0)+(V[c].bx||0)>0).sort((a,b)=>((V[b].bm||0)+(V[b].bx||0))-((V[a].bm||0)+(V[a].bx||0))).slice(0,60).forEach(c=>{const o=el('option',MV.lib[c]);o.value=c;sp.append(o);});lp.append(sp);reg.append(lp);
 const out5=el('div');c5.append(out5);
 function tensions(){
  out5.replaceChildren();const h=+sh.value,lib=h===1?'sur un an':'sur un trimestre';
  const ech=Fi.echeance1an,partEtr=Fi.etranger/Fi.dette;
  /* A. fermeture des marches */
  const besoin=(Fi.deficit+(ech||0))*h;
  const parEpargne=(+iEpa.value||0)/100*E.capacite*h;
  const parRenouv=(+iRen.value||0)/100*(ech||0)*h*(1-partEtr);
  const reste=Math.max(0,besoin-parEpargne-parRenouv);
  out5.append(el('h3','1. Les marchés se ferment à l’État','simH'));
  const st=el('section',null,'stats');
  st.append(carte('Besoin de financement '+lib,md(besoin),'Déficit de '+Fi.annee+' ('+md(Fi.deficit)+' par an) et dette arrivant à échéance dans l’année ('+(ech?md(ech):'non disponible')+'), au prorata de la période'),
   carte('Dont dette détenue à l’étranger qui arrive à échéance',md((ech||0)*h*partEtr),'Si l’étranger détient la même part des titres courts que de toute la dette ('+nf1.format(partEtr*100)+' %) : hypothèse, la répartition par échéance et par détenteur n’est pas publiée'),
   carte('Trouvé hors marché',md(parEpargne+parRenouv),md(parEpargne)+' d’épargne nouvelle des ménages, '+md(parRenouv)+' de renouvellement par les détenteurs résidents'),
   carte('Reste à financer',md(reste),'Par la Banque de France (point 2) ou par une baisse de dépenses'));
  out5.append(st);
  /* B. Banque de France */
  out5.append(el('h3','2. La Banque de France finance le reste','simH'));
  out5.append(el('p','Il faudrait '+md(reste)+' '+lib+', soit '+nf1.format(reste/Fi.pib*100)+' % du PIB de '+Fi.annee+'. La Banque de France détient déjà '+(Fi.bdf?md(Fi.bdf):'un montant non disponible')+' de dette publique française'+(Fi.bdf?' (fin '+Fi.annee+', M7_DETTE_DETENTEURS)':'')+'. Ce financement direct est aujourd’hui interdit par les traités européens : voir l’étude écrite, au dépôt. L’outil ne chiffre ni l’inflation ni le change qui pourraient en résulter.','agPetit'));
  /* C. compensation */
  const c=sp.value,v=V[c]||{};
  const paie=((v.bm||0)+(v.sm||0)+(v.rv||0))*h,recoit=((v.bx||0)+(v.sx||0)+(v.rr||0))*h;
  out5.append(el('h3','3. Compensation des paiements avec '+MV.lib[c],'simH'));
  const st3=el('section',null,'stats');
  st3.append(carte('La France paie au pays '+lib,md(paie),'Biens et services achetés, revenus d’investissement versés'),
   carte('La France reçoit du pays '+lib,md(recoit),'Biens et services vendus, revenus d’investissement reçus'),
   carte('Reste à régler après compensation',md(Math.abs(paie-recoit)),(paie>recoit?'Dû par la France au pays':'Dû par le pays à la France')+' ; '+md(Math.min(paie,recoit))+' n’ont plus besoin de circuler'));
  out5.append(st3);
  out5.append(el('p','Hypothèses : flux réguliers au cours de l’année ; '+((v.sm==null||v.rv==null)?'services ou revenus non publiés pour ce pays, comptés pour zéro ; ':'')+'la compensation suppose un accord entre les deux pays (chambre de compensation ou banques centrales) : voir l’étude écrite.','agPetit'));
  /* D. echange de titres */
  out5.append(el('h3','4. Échange de titres de dette publique avec '+MV.lib[c],'simH'));
  if(v.tpp==null){out5.append(el('p','Non disponible : ce pays ne publie pas la part publique des titres français qu’il détient (seuls 24 pays la publient, M5_DETTE_PAR_PAYS).','agPetit'));}
  else{const sw=Math.min(v.tpp,v.tpf||0);
   const st4=el('section',null,'stats');
   st4.append(carte('Dette publique française détenue dans le pays',md(v.tpp),'Fin '+MV.per.tpp+', FMI'),carte('Dette publique du pays détenue en France',v.tpf==null?'non disponible':md(v.tpf),'Fin '+MV.per.tpf+', FMI'),
    carte('Échangeable titre contre titre',md(sw),'Reste détenu dans le pays : '+md(v.tpp-sw)));
   out5.append(st4);
   out5.append(el('p','Ces titres appartiennent surtout à des banques, assureurs et fonds, pas aux États : un échange suppose leur accord ou un accord entre États qui les y conduise. Le pays est celui où les titres sont conservés.','agPetit'));}
 }
 [sh,iEpa,iRen,sp].forEach(i=>i.addEventListener('change',tensions));
 M.ecoutes=(M.ecoutes||[]).concat([etape4]);
 ancre.parentNode.insertBefore(sec4,ancre);ancre.parentNode.insertBefore(sec5,ancre);
 etape4();tensions();
}
if(typeof module!=='undefined')module.exports={construire,calculer,calculer2,panier,a38DuProduit};
else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',demarrer);else demarrer();
})();

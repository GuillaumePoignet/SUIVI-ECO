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
 return {P,n,x,L,coefVA,coefImp,coefTax,coefEmp,coefCap,invTot,invDom,libP,fb,libB,ecart,g38,rendement,finances:finances(T),epargne:epargne(T)};
}

/* Point de depart des finances publiques : derniere annee commune aux fichiers */
function finances(T){
 const apu={},pib={},det={};
 for(const r of lireLong(T.apu))if(r.code==='S13'&&r.vue==='courant')(apu[r.annee]=apu[r.annee]||{})[r.grandeur]=+r.valeur;
 for(const r of lireLong(T.pib))if(r.pib_courant_MEUR)pib[r.annee]=+r.pib_courant_MEUR;
 for(const r of lireLong(T.detenteurs))if(r.grandeur==='dette_detenue_valeur_nominale')(det[r.annee]=det[r.annee]||{})[r.code]=+r.valeur;
 const an=Object.keys(apu).filter(a=>pib[a]&&det[a]&&det[a].TOT&&apu[a].interets_verses).sort().pop();
 const A=apu[an];
 const prel=(A.impots_production_importation_recus||0)+(A.impots_courants_revenu_patrimoine_recus||0)+(A.cotisations_sociales_recues||0);
 let tx=null,txPer='';for(const r of lireLong(T.taux))if(r.code==='FR'&&r.grandeur==='taux_souverain_10_ans'){const k=r.annee+'-'+r.periode;if(k>txPer){txPer=k;tx=+r.valeur;}}
 const mois=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 const m=/^(\d{4})-M(\d{2})$/.exec(txPer);
 return {annee:an,pib:pib[an],dette:det[an].TOT,etranger:det[an].S2||0,tauxPrel:prel/pib[an],deficit:-(A.capacite_besoin_financement||0),
  interets:A.interets_verses,tauxMoyen:A.interets_verses/det[an].TOT,tauxMarche:tx/100,periodeTaux:m?mois[+m[2]-1]+' '+m[1]:txPer};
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
 const pE=(o.marches+o.epargne)/100,pM=pE?o.marches/(o.marches+o.epargne):1;
 const vaOp=lignes.reduce((s,[b,v])=>s+v*(M.rendement[b]||0),0); /* VA d'exploitation par an et par annee d'investissement */
 let dD=0;const ans=[];
 for(let t=1;t<=H;t++){
  const chantier=t<=N?R.va:0;
  const expl=o.continue?vaOp*Math.min(t-1,N):0; /* les installations des annees deja finies produisent */
  const va=chantier+expl;
  const depense=t<=N?I*pE:0,recettes=Fi.tauxPrel*va,interets=o.taux/100*dD;
  const deficit=depense-recettes+interets;dD+=deficit;
  const pib=Fi.pib+va;
  ans.push({t,depense,recettes,interets,deficit,dD,pib,ratio:(Fi.dette+dD)/pib,va});
 }
 const etr=(Fi.etranger+dD*pM*Fi.etranger/Fi.dette)/(Fi.dette+dD);
 return {ans,N,etr,vaOp};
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
 td.append(el('h2','Ton scénario : ce que l’investissement fait tourner'),el('p','Choisis les branches où investir et les montants. L’outil suit chaque euro à travers les achats des branches entre elles (tableau entrées-sorties 2022) et dit la production entraînée, ce qui part en importations, les emplois et le capital à installer. Étape 1 sur 4 ; l’étape 2 (déficit et dette) et l’étape 3 (financement par l’épargne) sont juste en dessous. Les pays viendront ensuite.'));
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
 const iTx=champ('Taux d’intérêt de la dette nouvelle',(Math.round(M.finances.tauxMarche*10000)/100),0,15,0.05,'% (taux à 10 ans, '+M.finances.periodeTaux+')');
 const lc=el('label',null,'case');const cC=el('input');cC.type='checkbox';lc.append(cC,document.createTextNode(' Après chaque année de chantier, les installations produisent et rapportent des impôts'));reg.append(lc);
 const out2=el('div');c2.append(out2);
 let L=[],R=null;
 function etape2(){
  out2.replaceChildren();if(!R)return;
  const m=+iMar.value||0,e=+iEpa.value||0,im=+iImp.value||0;
  if(Math.abs(m+e+im-100)>0.01){out2.append(el('p','Les trois parts de financement doivent faire 100 % (ici '+nf0.format(m+e+im)+' %).','agPetit'));return;}
  afficher2(M,calculer2(M,R,L,{duree:Math.max(1,Math.min(15,Math.round(+iDur.value||1))),marches:m,epargne:e,taux:+iTx.value||0,continue:cC.checked}),out2,cC.checked);
 }
 [iDur,iMar,iEpa,iImp,iTx,cC].forEach(i=>i.addEventListener('change',etape2));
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
  b.onclick=()=>{const e=Math.min(100,Math.round(couv*100)),im=Math.min(+iImp.value||0,100-e);iEpa.value=e;iImp.value=im;iMar.value=100-e-im;etape2();sec2.scrollIntoView({behavior:'smooth'});};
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
  R=calculer(M,L);afficher(M,R,out);etape2();etape3();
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
  'Détenteurs : la dette placée sur les marchés est détenue à l’étranger dans la même proportion qu’aujourd’hui ; celle placée auprès de l’épargne des Français est détenue en France.'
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
if(typeof module!=='undefined')module.exports={construire,calculer,calculer2,panier,a38DuProduit};
else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',demarrer);else demarrer();
})();

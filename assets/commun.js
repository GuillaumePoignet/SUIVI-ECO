'use strict';
/* SUIVI-ECO - couche de donnees commune.
   Lit le depot prive en mode brut, decouvre les colonnes des fichiers
   au format long (annee|periode ; ... ; valeur) et fournit filtres,
   series temporelles et valeurs de cartes, sans rien recalculer d'autre
   que des rapports toujours etiquetes. Regle absolue : aucune somme de
   codes n'est fabriquee, les nomenclatures du depot etant souvent
   emboitees (S13 contient S1311) ou non additives (des taux). */

const DEPOT='GuillaumePoignet/DEPOT-AGENT-ECO';
const AUJ=new Date().toISOString().slice(0,10);
/* Menu MECE (PLAN.md, 13/12/2026) : une entrée par module, plus une entrée
   pour les outils transverses (agent Eco, simulation). Le quatrième
   élément liste les sections d'une entrée, quand une page trop lourde a été
   séparée : la section appartient à son module, elle n'a pas d'entrée. */
const NAV=[
  ['vue-densemble','Vue d’ensemble','vue-densemble.html'],
  ['branches','Production et branches','branches.html'],
  ['population','Population et territoires','population.html',[['population','Population et emploi','population.html'],['communes','Communes','communes.html']]],
  ['menages','Ménages','menages.html'],
  ['commerce','Échanges et pays','commerce.html'],
  ['finances','Finances publiques','finances-publiques.html'],
  ['capital','Financement et dette','capital.html'],
  ['monde','Monde','monde.html',[['monde','Conjoncture','monde.html'],['dependances','Dépendances','dependances.html']]],
  ['services','Logement, social, éducation','services.html'],
  ['environnement','Environnement et énergie','environnement.html'],
  ['notes','Notes et études','notes.html'],
  ['outils','Agent et simulation','agent.html',[['agent','Agent Eco','agent.html'],['simulation','Simulation','simulation.html']]]
];

/* ---------- outils ---------- */
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const el=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
const nf0=new Intl.NumberFormat('fr-FR');
const nf1=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1});
const nf2=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const nf4=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:4});
const fmtPct=v=>(v>=0?'+':'−')+nf1.format(Math.abs(v))+' %';
const ech=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const DATE_OK=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const anneeFrac=iso=>{const p=iso.split('-').map(Number);return p[0]+((p[1]||1)-1)/12+((p[2]||1)-1)/365;};
const dFR=iso=>String(iso).split('-').reverse().join('/');
const fHM=d=>String(d.getHours()).padStart(2,'0')+'h'+String(d.getMinutes()).padStart(2,'0');
const dfPlein=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric'});
function lignes(txt){return txt.split(/\r?\n/);}
function entete(txt){return lignes(txt).filter(l=>l.startsWith('#')).join('\n');}
function champsCSV(ligne){
  if(!ligne.includes('"'))return ligne.split(';');
  const champs=[];let champ='',entreGuillemets=false;
  for(let i=0;i<ligne.length;i++){
    const c=ligne[i];
    if(c==='"' && entreGuillemets && ligne[i+1]==='"'){champ+='"';i++;}
    else if(c==='"' && (entreGuillemets || champ===''))entreGuillemets=!entreGuillemets;
    else if(c===';' && !entreGuillemets){champs.push(champ);champ='';}
    else champ+=c;
  }
  champs.push(champ);return champs;
}
function corps(txt){const L=lignes(txt).filter(l=>l&&!l.startsWith('#'));const head=(L[0]||'').split(';');return {head,rows:L.slice(1).map(champsCSV)};}
function num(x){if(x==null||x==='')return null;const n=Number(String(x).replace(',','.'));return isNaN(n)?null:n;}
function periodeX(t){
  t=String(t);
  if(/^\d{4}$/.test(t))return +t;
  let m=t.match(/^(\d{4})-T([1-4])$/i);if(m)return +m[1]+(+m[2]-1)/4;
  m=t.match(/^(\d{4})-M(\d{2})$/i);if(m&&+m[2]>=1&&+m[2]<=12)return +m[1]+(+m[2]-1)/12;
  m=t.match(/^(\d{4})-(\d{2})$/);if(m&&+m[2]>=1&&+m[2]<=12)return +m[1]+(+m[2]-1)/12;
  if(DATE_OK.test(t))return anneeFrac(t);
  return NaN;
}
/* Les noms de grandeurs viennent des fichiers, en minuscules et sans accents :
   on les rend presentables sans jamais en changer le sens. */
const MOTS={occupes:'occupés',difficulte:'difficulté',acces:'accès',age:'âge',groupe:'groupe',herite:'hérité',recu:'reçu',verse:'versé',pieces:'pièces',enregistrees:'enregistrées',preengagee:'pré-engagée',television:'télévision',mediane:'médiane',nationalite:'nationalité',divortialite:'divortialité',nuptialite:'nuptialité',fecondite:'fécondité',mortalite:'mortalité',projetee:'projetée',etrangers:'étrangers',etranger:'étranger',nes:'nés',qualifies:'qualifiés',operateurs:'opérateurs',employes:'employés',armees:'armées',elementaires:'élémentaires',occupees:'occupées',ecart:'écart',etats:'États',bresil:'Brésil',controle:'contrôle',europeenne:'européenne',utilisee:'utilisée',competence:'compétence',competences:'compétences',numerique:'numérique',numeriques:'numériques',utilise:'utilisé',delinquance:'délinquance',declaree:'déclarée',diplomes:'diplômés',isblsm:'ISBLSM',uta:'UTA',collectivites:'collectivités',publique:'publique',manufacturiere:'manufacturière',invalidite:'invalidité',sante:'santé',medecins:'médecins',esperance:'espérance',annees:'années',incapacite:'incapacité',complementaires:'complémentaires',beneficiaires:'bénéficiaires',severe:'sévère',tres:'très',enseignement:'enseignement',superieur:'supérieur',precoces:'précoces',diplome:'diplôme',apres:'après',etudes:'études',lycee:'lycée',education:'éducation',college:'collège',prelevements:'prélèvements',emissions:'émissions',dechets:'déchets',procedes:'procédés',energetique:'énergétique',interieure:'intérieure',dependance:'dépendance',intensite:'intensité',activites:'activités',energies:'énergies',electricite:'électricité',artificialises:'artificialisés',rapporte:'rapporté',electriques:'électriques',utcatf:'UTCATF',co2e:'CO2e',kgep:'kgep',ktep:'ktep',detenue:'détenue',detenus:'détenus',detenues:'détenues',detenteurs:'détenteurs',echeance:'échéance',residuelle:'résiduelle',francais:'français',france:'France',a:'à',numeraire:'numéraire',pib:'PIB',ipc:'IPC',tva:'TVA',apu:'APU',fbcf:'FBCF',etp:'ETP',pct:'%',meur:'',eur:'euros',
  etat:'État',menages:'ménages',depot:'dépôt',interet:'intérêt',salaries:'salariés',reel:'réel',reelle:'réelle',energie:'énergie','economie':'économie',societes:'sociétés','annee':'année',
  ca:'chiffre d’affaires',bce:'BCE',oat:'OAT',hs2:'HS2',iso3:'ISO3',pcs:'PCS',coicop:'COICOP',
  activite:'activité',agregat:'agrégat',ajoutee:'ajoutée',ajuste:'ajusté',capacite:'capacité',capacites:'capacités',chomage:'chômage',creance:'créance',creations:'créations',credit:'crédit',credits:'crédits',deces:'décès',decile:'décile',depense:'dépense',depots:'dépôts',duree:'durée',emission:'émission',epargne:'épargne',etablissements:'établissements',excedent:'excédent',exportes:'exportés',exterieure:'extérieure',exterieur:'extérieur',facilite:'facilité',financiere:'financière',financieres:'financières',importes:'importés',impots:'impôts',imputees:'imputées',interdecile:'interdécile',interets:'intérêts',interieur:'intérieur',intermediaire:'intermédiaire',intermediaires:'intermédiaires',legales:'légales',manufactures:'manufacturés',matiere:'matière',matieres:'matières',median:'médian',miniere:'minière',numeraire:'numéraire',pauvrete:'pauvreté',pondere:'pondéré',pret:'prêt',propriete:'propriété',recues:'reçues',recus:'reçus',region:'région',regions:'régions',remuneration:'rémunération',remunerations:'rémunérations',renovation:'rénovation',residences:'résidences',salarie:'salarié',travaillees:'travaillées',unites:'unités',versees:'versées',verses:'versés',categorie:'catégorie',categories:'catégories',securite:'sécurité',fiscalite:'fiscalité',periode:'période',generale:'générale',depenses:'dépenses',ppa:'PPA',cvs:'CVS',gini:'Gini',mfn:'NPF',vie:'de vie'};

/* Les codes de periode des fichiers - 2026-M08, 2026-T2 - sont faits pour les
   machines. On les ecrit en francais partout ou un lecteur les voit. */
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
/* Une etiquette isolee prend la majuscule ; dans une phrase - « vs juillet
   2026 » - on garde la minuscule, d'ou deux fonctions. */
function majDebut(s){s=String(s||'');return s?s.charAt(0).toUpperCase()+s.slice(1):s;}
function libPeriodeMaj(t){return majDebut(libPeriode(t));}
function libPeriode(t){
  t=String(t==null?'':t);
  let m=t.match(/^(\d{4})-M(\d{2})$/i);
  if(m&&+m[2]>=1&&+m[2]<=12)return MOIS[+m[2]-1]+' '+m[1];
  m=t.match(/^(\d{4})-T([1-4])$/i);
  if(m)return (m[2]==='1'?'1er':m[2]+'e')+' trimestre '+m[1];
  m=t.match(/^(\d{4})-(\d{2})$/);
  if(m&&+m[2]>=1&&+m[2]<=12)return MOIS[+m[2]-1]+' '+m[1];
  if(DATE_OK.test(t)){const p=t.split('-');return (+p[2])+' '+MOIS[+p[1]-1]+' '+p[0];}
  return t;
}
function pretty(g){
  /* « 10ans » se lit mal : on separe le nombre de son unite. */
  let s=String(g==null?'':g).replace(/_/g,' ').replace(/(\d)(ans|mois|an)\b/gi,'$1 $2').trim();
  s=s.split(' ').map(m=>MOTS[m.toLowerCase()]!==undefined?MOTS[m.toLowerCase()]:m).filter(Boolean).join(' ');
  return s?s.charAt(0).toUpperCase()+s.slice(1):s;
}
function fmtU(v,u){
  if(v==null)return {court:'—',exact:null};
  const ul=String(u||'').toLowerCase();
  if(/meur|millions d/.test(ul)){
    /* Tout en milliards : deux unites pour une meme grandeur font hesiter le
       lecteur sans rien lui apprendre. */
    if(Math.abs(v)>=1000)return {court:nf1.format(v/1000)+' Md€',exact:null};
    return {court:nf2.format(v/1000)+' Md€',exact:null};
  }
  if(/^musd$/.test(ul)){
    /* Millions de dollars, comme les millions d'euros : en milliards. */
    if(Math.abs(v)>=1000)return {court:nf1.format(v/1000)+' Md$',exact:null};
    return {court:nf2.format(v/1000)+' Md$',exact:null};
  }
  if(/pct|%/.test(ul))return {court:(Math.abs(v)<10?nf2:nf1).format(v)+' %',exact:null};
  if(/millier/.test(ul))return {court:nf0.format(Math.round(v))+' milliers',exact:null};
  if(/^euros?$|^eur$/.test(ul)&&Math.abs(v)>=1e6){
    /* Un montant en euros d'un fichier de douane - 4 043 267 150 - se lit mal
       ecrit en entier : on l'ecrit en millions ou milliards, sans l'arrondir
       au-dela de ce que l'unite affichee permet. */
    if(Math.abs(v)>=1e9)return {court:nf1.format(v/1e9)+' Md€',exact:null};
    return {court:nf0.format(Math.round(v/1e6))+' M€',exact:null};
  }
  if(/^usd$/.test(ul)&&Math.abs(v)>=1e6){
    if(Math.abs(v)>=1e9)return {court:nf1.format(v/1e9)+' Md$',exact:null};
    return {court:nf0.format(Math.round(v/1e6))+' M$',exact:null};
  }
  if(/^euros?$|^eur$/.test(ul)){
    /* Un cours de change inverse vaut moins qu'un euro : arrondir a l'unite
       affichait « 1 € » sur toute la courbe. On garde les decimales sous 100. */
    if(Math.abs(v)>=100)return {court:nf0.format(Math.round(v))+' €',exact:null};
    return {court:(Math.abs(v)>=1?nf2:nf4).format(v)+' €',exact:null};
  }
  const c=Math.abs(v)>=1000?nf0.format(Math.round(v)):(Math.abs(v)>=10?nf1.format(v):nf4.format(v));
  /* Une unite venue d'un fichier s'ecrit avec des tirets bas : on ne les montre
     jamais a l'ecran, sans majuscule puisqu'elle suit un nombre. */
  const uu=u?String(u).replace(/_/g,' ').replace(/\bEUR\b/g,'€').replace(/\bUSD\b/g,'$').trim()
    .split(' ').map(w=>{const k=w.toLowerCase();return MOTS[k]?MOTS[k]:w;}).join(' '):'';
  return {court:c+(uu?' '+uu:''),exact:null};
}

/* ---------- acces au depot ---------- */
/* Une cle collee traine souvent un caractere invisible - espace insecable,
   marque de direction, saut de ligne. Le navigateur refuse alors de construire
   l'en-tete HTTP et renvoie une erreur incomprehensible. On ne garde donc que
   l'ASCII imprimable, et on previent au moment de la saisie. */
function nettoyerCle(s){return String(s||'').replace(/[^\x21-\x7E]/g,'');}
function cleActuelle(){return nettoyerCle(localStorage.getItem('se_cle')||sessionStorage.getItem('se_cle')||'');}
async function ghTexte(chemin){
  const r=await fetch('https://api.github.com/repos/'+DEPOT+'/contents/'+chemin+'?ref=main',
    {headers:{Authorization:'Bearer '+cleActuelle(),Accept:'application/vnd.github.raw'}});
  if(r.status===401||r.status===403)throw new Error('AUTH');
  if(r.status===404)throw new Error('ABSENT:'+chemin);
  if(!r.ok)throw new Error('HTTP '+r.status);
  return r.text();
}
async function ghApi(suite){
  const r=await fetch('https://api.github.com/repos/'+DEPOT+'/'+suite,
    {headers:{Authorization:'Bearer '+cleActuelle(),Accept:'application/vnd.github+json'}});
  if(r.status===401||r.status===403)throw new Error('AUTH');
  if(!r.ok)throw new Error('HTTP '+r.status);
  return r.json();
}

/* ---------- lecture des fichiers longs ---------- */
function parseLong(txt){
  const c=corps(txt),head=c.head,rows=c.rows;
  const iV=head.indexOf('valeur');
  let iT=head.indexOf('annee');if(iT<0)iT=head.indexOf('periode');
  if(iV<0||iT<0)return {type:'table',head,rows};
  /* Fichiers infra-annuels : l'annee et la periode forment ensemble le temps.
     Les traiter separement ferait du mois un filtre, et la page s'ouvrirait sur
     un mois quelconque au lieu du dernier point connu. */
  const iP=(head.indexOf('annee')>=0)?head.indexOf('periode'):-1;
  const catsAll=[];head.forEach((h,i)=>{if(i!==iT&&i!==iV&&i!==iP)catsAll.push(h);});
  const vals={},seen={};for(const cc of catsAll){vals[cc]=[];seen[cc]={};}
  const libInterne={};const obs=[];
  for(const r of rows){
    const t=(iP>=0&&r[iP])?(r[iT]+'-'+r[iP]):r[iT];
    const x=periodeX(t),v=num(r[iV]);const co={};
    head.forEach((h,i)=>{if(i!==iT&&i!==iV&&i!==iP)co[h]=r[i];});
    if(co.libelle!=null&&co.code!=null&&!(co.code in libInterne))libInterne[co.code]=co.libelle;
    obs.push({t,x,v,c:co});
    for(const cc of catsAll){const vv=co[cc];if(!seen[cc][vv]){seen[cc][vv]=1;vals[cc].push(vv);}}
  }
  /* Une colonne de note de la source - secret statistique, valeur provisoire -
     qualifie un chiffre, elle ne se choisit pas : ce n'est pas une facette. */
  const facettes=catsAll.filter(cc=>cc!=='unite'&&cc!=='libelle'&&!/^(note|notes|statut|secret|flag)$/i.test(cc)&&vals[cc].length>1);
  return {type:'serie',head,obs,vals,facettes,libInterne};
}
function axeDe(parsed){
  const head=parsed.head,rows=parsed.rows||[];
  let iC=head.indexOf('code');if(iC<0)iC=0;
  let iL=head.indexOf('libelle');if(iL<0)iL=head.length>1?1:0;
  /* Quand la table nomme aussi un pays ou une zone, on l'accroche au libelle :
     « Yuan renminbi, Chine » se comprend, « CNY » non. */
  const iZ=head.indexOf('zone')>=0?head.indexOf('zone'):head.indexOf('pays');
  const m={};
  for(const r of rows){
    /* Les tables de pays europeennes trainent des notes de perimetre - « incl.
       German Democratic Republic 'DD' from 1991 » - utiles a la source, pas au
       lecteur d'un classement : on les retire de l'affichage seulement. */
    let lib=String(r[iL]||'').replace(/\s*\((incl\.|excl\.)[^)]*\)/g,'').trim();
    if(iZ>=0&&r[iZ]&&lib.toLowerCase().indexOf(String(r[iZ]).toLowerCase())<0)lib=lib+', '+r[iZ];
    m[r[iC]]=lib;
  }
  return m;
}
/* Le monde entier est un total comme un autre : classe parmi les pays, il
   ecrasait le premier rang et faussait toutes les parts. */
function estTotal(code,lib){return /^(TOT|TOTAL|ENS|_T|MONDE|WORLD|WLD|G001)$/i.test(String(code))||/total|ensemble/i.test(String(lib||''));}
/* Un axe peut etre une table unique (champ code) ou un jeu de tables, une par
   champ - code, code2, code3 - quand le fichier croise plusieurs nomenclatures. */
function axePour(axe,champ){
  if(!axe)return null;
  if(typeof axe==='object'&&(axe.code||axe.code2||axe.code3))return axe[champ||'code']||null;
  return (champ&&champ!=='code')?null:axe;
}
function libCode(s,axe,code,champ){
  const a=axePour(axe,champ);
  return (a&&a[code])||(s.libInterne&&s.libInterne[code])||code;
}
/* Le nom d'un choix : « code2 » ne dit rien au lecteur. Quand la colonne de
   niveau voisine ne porte qu'une valeur - FAMILLE, PAYS, A38 - c'est elle qui
   nomme le choix. */
const NIVEAUX={FAMILLE:'Famille',PAYS:'Pays',A10:'Branche',A17:'Branche',A21:'Branche',A38:'Branche',A88:'Branche',BNS:'Branche',
  REG:'Région',DEP:'Département',COM:'Commune',COICOP:'Fonction de consommation',SECTEUR:'Secteur',DEVISE:'Monnaie',
  HS2:'Produit',HS4:'Produit',HS6:'Produit',CATENT:'Catégorie d’entreprise',FORME:'Forme d’entreprise',CHAMP:'Champ',
  ZONE:'Zone',SEXE:'Sexe',AGE:'Âge',TAILLE:'Taille',TRANCHE:'Tranche d’effectif',PCS:'Catégorie sociale',STATUT:'Statut',
  MATIERE:'Matière',PRODUIT:'Produit',INSTRUMENT:'Instrument',FONCTION:'Fonction',FOURNISSEUR:'Fournisseur et produit',CLIENT:'Client'};
function libChamp(s,f){
  const m=String(f).match(/^code(\d*)$/);
  if(m){
    const nv=s.vals&&s.vals['niveau'+m[1]];
    if(nv&&nv.length===1){const k=String(nv[0]).toUpperCase();if(NIVEAUX[k])return NIVEAUX[k];}
    return m[1]?'Poste':'Choix';
  }
  if(f==='grandeur')return 'Mesure';
  if(f==='vue')return 'Vue';
  if(/^niveau\d*$/.test(f))return 'Niveau de détail';
  return pretty(f);
}
const VUES={courant:'En valeur',volume:'En volume',indice_prix:'En prix',brut:'Données brutes',cvs:'Corrigé des variations saisonnières',moyenne:'Moyenne de la période'};
function libFacette(s,axe,champ,v){
  if(champ==='vue'&&VUES[v])return VUES[v];
  if(!/^code\d*$/.test(champ))return pretty(v);
  const l=libCode(s,axe,v,champ);
  /* Sans table de libelles, un code fait de mots - Batteries_lithium - se lit
     en mots ; un code court reste tel quel. */
  return l===v?String(v).replace(/_/g,' '):(l+' ('+v+')');
}
function filtrer(s,choix){
  return s.obs.filter(o=>{for(const k in choix){const v=choix[k];if(v==null)continue;if(o.c[k]!==v)return false;}return true;});
}
function serieTemps(rows){
  const m={},ord=[];let ecartes=0;
  for(const o of rows){
    if(o.v==null||isNaN(o.x)){ecartes++;continue;}
    if(!(o.t in m))ord.push(o.t);
    m[o.t]=o;
  }
  const pts=ord.map(t=>m[t]).sort((a,b)=>a.x-b.x).map(o=>({t:o.t,x:o.x,v:o.v}));
  return {pts,ecartes};
}
function uniteDe(rows){for(const o of rows){if(o.c.unite)return o.c.unite;}return '';}
function defautChoix(s,axe,motif){
  const ch={};
  for(const f of s.facettes){
    const vs=s.vals[f];
    if(f==='grandeur')ch[f]=(motif&&vs.find(g=>String(g).toLowerCase().indexOf(motif)>=0))||vs[0];
    else if(f==='vue')ch[f]=vs.indexOf('brut')>=0?'brut':vs[0];
    else if(f==='code'){const tot=vs.find(cc=>estTotal(cc,libCode(s,axe,cc)));ch[f]=tot||vs[0];}
    else ch[f]=vs[0];
  }
  return ch;
}
/* Valeur d'une carte : une observation reelle du fichier, jamais un agregat
   fabrique. Les axes de codes retiennent l'ensemble quand il existe, sinon le
   poste demande par la page, sinon le premier poste qui porte des valeurs - et
   il est toujours nomme sous le chiffre. */
function estCodeFacette(f){return f==='code'||/^code\d+$/.test(f);}
function carteValeur(s,axe,motif,codeVoulu){
  const uneGrandeur=!s.vals.grandeur||s.vals.grandeur.length<2;
  const ch={};let gMatched=uneGrandeur;
  for(const f of s.facettes){
    const vs=s.vals[f];
    if(f==='grandeur'){const m=motif?vs.find(g=>String(g).toLowerCase().indexOf(motif)>=0):null;gMatched=!!m||uneGrandeur;ch[f]=m||vs[0];}
    else if(f==='vue')ch[f]=vs.indexOf('brut')>=0?'brut':vs[0];
    else ch[f]=null;
  }
  const notes=[];
  for(const f of s.facettes){
    if(f==='grandeur'||f==='vue')continue;
    const vs=s.vals[f];
    let choisi=null;
    if(estCodeFacette(f)){
      /* codeVoulu : un code, ou un objet par facette ({code:'TOTAL',code2:'N11N'}). */
      const voulu=(codeVoulu&&typeof codeVoulu==='object')?codeVoulu[f]:codeVoulu;
      if(voulu&&vs.indexOf(voulu)>=0)choisi=voulu;
      if(!choisi)choisi=vs.find(cc=>estTotal(cc,libCode(s,axe,cc)))||null;
    }
    if(!choisi){
      for(const v of vs){
        ch[f]=v;
        if(filtrer(s,ch).some(o=>o.v!=null&&!isNaN(o.x))){choisi=v;break;}
      }
      if(!choisi)choisi=vs[0];
    }
    ch[f]=choisi;
    if(vs.length>1)notes.push(libCode(s,axe,choisi));
  }
  const g=ch.grandeur||(s.vals.grandeur?s.vals.grandeur[0]:'');
  const rows=filtrer(s,ch);
  const pts=serieTemps(rows).pts;
  if(!pts.length)return null;
  const der=pts[pts.length-1];
  /* On remonte jusqu'au dernier point QUI DIFFERE : sur une serie en paliers -
     un taux directeur - comparer a la periode precedente affiche « +0,00 » et
     n'apprend rien ; ce qui compte est la date du dernier mouvement. */
  let av=null;
  for(let i=pts.length-2;i>=0;i--){ if(pts[i].v!==der.v){av=pts[i];break;} }
  if(!av&&pts.length>1)av=pts[pts.length-2];
  return {g,gMatched,t:der.t,v:der.v,prevT:av?av.t:null,prevV:av?av.v:null,u:uniteDe(rows),codeNote:notes.join(' · ')};
}

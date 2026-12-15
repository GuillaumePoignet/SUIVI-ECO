'use strict';
/* SUIVI-ECO - partage de la valeur et taux de profit, par branche.
   Audit du 14/12/2026 (regards marxiste et economiste) : le socle mesurait la
   circulation, pas le partage de ce qui est produit. Rien n'est grave : les
   ratios se calculent ICI, a la lecture, a partir de trois fichiers du depot,
   puis s'affichent avec les panneaux ordinaires (courbes et classement).
   - part des salaires = remunerations / valeur ajoutee
   - taux de marge = excedent brut (revenu mixte compris) / valeur ajoutee
   - taux de profit brut = excedent brut / capital fixe net en debut d'annee
   - capital par emploi = capital fixe net / emploi en equivalent temps plein */

/* Branches A17 du depot -> postes NACE d'Eurostat du fichier de capital. */
const A17_NACE={AZ:['A'],DE:['B','D','E'],C1:['C10-C12'],C2:['C19'],C3:['C26','C27','C28'],C4:['C29_C30'],
  C5:['C13-C15','C16-C18','C20','C21','C22_C23','C24_C25','C31-C33'],FZ:['F'],GZ:['G'],HZ:['H'],IZ:['I'],JZ:['J'],
  KZ:['K'],LZ:['L'],MN:['M_N'],OQ:['O-Q'],RU:['R-U'],TOTAL:['TOTAL']};

function pPartage(zone,cfg,D){
  const T=D[cfg.comptes],K=D[cfg.capital],E=D[cfg.emploi];
  if(!T||!K||!E){const sh=panneauShell(zone,cfg.titre||'Partage de la valeur',cfg.quoi);
    sh.corps.innerHTML='<p class="note">Un des trois fichiers manque.</p>';return;}
  /* Index annee|code|grandeur -> valeur, en lisant les lignes du format long. */
  function idx(F,garde){
    const c=corps(F.txt),h=c.head,m={};
    const iA=h.indexOf('annee'),iC=h.indexOf('code'),iG=h.indexOf('grandeur'),iV=h.indexOf('valeur'),iVu=h.indexOf('vue');
    const iC2=h.indexOf('code2');
    for(const r of c.rows){
      if(!garde(r,{iC2,iVu,iG}))continue;
      const v=parseFloat(r[iV]);if(isNaN(v))continue;
      m[r[iA]+'|'+r[iC]+'|'+r[iG]]=v;
    }
    return m;
  }
  const mT=idx(T,(r,i)=>r[i.iVu]==='courant');
  const mK=idx(K,(r,i)=>r[i.iC2]==='N11N'&&r[i.iVu]==='courant');
  const mE=idx(E,(r,i)=>r[i.iG]==='emploi_total_etp');
  const kDe=function(a,code){
    let s=0;for(const n of A17_NACE[code]){const v=mK[a+'|'+n+'|stock_capital_fixe'];if(v==null)return null;s+=v;}return s;
  };
  const lignes=['annee;code;niveau;grandeur;vue;valeur;unite'];
  const annees=new Set(Object.keys(mT).map(k=>k.split('|')[0]));
  for(const a of [...annees].sort()){
    for(const code of Object.keys(A17_NACE)){
      const va=mT[a+'|'+code+'|valeur_ajoutee'],ebe=mT[a+'|'+code+'|excedent_brut_revenu_mixte'],rem=mT[a+'|'+code+'|remuneration_salaries'];
      if(va==null||va<=0)continue;
      if(rem!=null)lignes.push([a,code,'A17','part_salaires','calcul',(rem/va*100).toFixed(2),'pct'].join(';'));
      if(ebe!=null)lignes.push([a,code,'A17','taux_marge','calcul',(ebe/va*100).toFixed(2),'pct'].join(';'));
      const k0=kDe(String(+a-1),code)??kDe(a,code);
      if(ebe!=null&&k0)lignes.push([a,code,'A17','taux_profit_brut','calcul',(ebe/k0*100).toFixed(2),'pct'].join(';'));
      const k=kDe(a,code),em=mE[a+'|'+code+'|emploi_total_etp'];
      if(k&&em)lignes.push([a,code,'A17','capital_par_emploi','calcul',(k/em).toFixed(1),'milliers_euros'].join(';'));
    }
  }
  const txt=lignes.join('\n');
  const p=parseLong(txt);
  D[cfg.cle]={chemin:'(calcul a la lecture)',txt:txt,serie:p,axeMap:null};
  const L={part_salaires:'Part des salaires',taux_marge:'Taux de marge',taux_profit_brut:'Taux de profit brut',capital_par_emploi:'Capital par emploi'};
  pMulti(zone,{type:'multi',fichier:cfg.cle,champ:'grandeur',debut:1976,fixe:{code:'TOTAL'},uniteY:'en %',
    valeurs:['part_salaires','taux_marge','taux_profit_brut'],libelles:L,
    titre:'Partage de la valeur et taux de profit, ensemble des branches, depuis 1976',
    quoi:'Sur 100 euros de richesse créée, la part qui va aux salaires (cotisations comprises) et celle qui reste en excédent brut, avant impôt sur les bénéfices, intérêts et dividendes ; et cet excédent rapporté au capital fixe engagé. Calcul à la lecture sur trois fichiers du dépôt.'},D);
  pClassement(zone,{type:'classement',fichier:cfg.cle,prefMotif:'taux_profit',
    titre:'Partage de la valeur et profit, branche par branche',
    quoi:'Choisis l’indicateur et l’année. Le capital par emploi mesure le capital fixe net engagé par emploi à temps plein, en milliers d’euros : c’est ce qui sépare une branche qui emploie beaucoup de travail d’une branche qui emploie beaucoup de machines.'},D);
  const sh=panneauShell(zone,'Comment lire ces ratios',null);
  sh.corps.innerHTML='<ul class="petit">'+
    '<li>Excédent brut : il comprend le revenu mixte des indépendants, qui rémunère aussi leur travail. Dans les branches à fort travail indépendant (agriculture, commerce, santé), la part des salaires sous-estime donc la part du travail.</li>'+
    '<li>Taux de profit brut : excédent brut rapporté au capital fixe net en début d’année (fin de l’année précédente), aux prix courants. Brut : l’usure du capital n’est pas déduite.</li>'+
    '<li>Les activités immobilières (LZ) comprennent les loyers que les propriétaires occupants se versent à eux-mêmes, et presque tout le parc de logements dans leur capital : leur taux de profit ne se compare pas aux autres.</li>'+
    '<li>Sources : comptes de branches de l’INSEE (M2_COMPTES_BRANCHES_A17), capital fixe d’Eurostat (M7_CAPITAL_FIXE_BRANCHES, postes NACE regroupés en 17 branches), emploi de l’INSEE (M2_EMPLOI_BRANCHES_A17).</li></ul>';
}

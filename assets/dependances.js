'use strict';
/* SUIVI-ECO - page dependances.html (refonte du 20/12/2026, decision du
   proprietaire : « que ca ressemble a quelque chose »).
   Deux panneaux calcules a l'affichage, sans donnee nouvelle :
   - pDependances : les dix dependances qui comptent, classees par une regle
     affichee et reglable (six signaux, seuils du tableau de bord par defaut) ;
   - pFicheFamille : tout ce que le depot sait d'une famille strategique, en
     mots : qui fournit, qui d'autre pourrait, par ou ca passe, ce que pese la
     France chez son fournisseur, droits de douane, mesures de l'Union.
   Sources : les fichiers M8 de la page ; chaque bloc dit lesquels. */

const DEP_FAMILLES={
 'Semi-conducteurs':'Semi-conducteurs','Batteries_lithium':'Batteries au lithium','Cellules_photovoltaiques':'Cellules photovoltaïques',
 'Aimants_permanents':'Aimants permanents','Produits_raffines_lourds':'Produits pétroliers raffinés lourds','Transformateurs_et_cables':'Transformateurs et câbles',
 'Navires_et_conteneurs':'Navires et conteneurs','Uranium':'Uranium','Silicium_electronique':'Silicium électronique','Antibiotiques':'Antibiotiques',
 'Engrais_potassiques':'Engrais potassiques','Gaz_rares':'Gaz rares','Autres_charbons':'Autres charbons','Nitrocellulose':'Nitrocellulose',
 'Gallium_et_germanium':'Gallium et germanium','Terres_rares':'Terres rares','Gaz_naturel_gazeux':'Gaz naturel par gazoduc','Dispositifs_medicaux':'Dispositifs médicaux',
 'Gaz_naturel_liquefie':'Gaz naturel liquéfié','Pompes_et_vannes':'Pompes et vannes','Roulements_et_moteurs':'Roulements et moteurs','Soja_et_tourteaux':'Soja et tourteaux',
 'Tourteaux_de_soja':'Soja et tourteaux','Cuivre_raffine':'Cuivre raffiné','Bois_de_construction':'Bois de construction','Charbon_bitumineux':'Charbon bitumineux','Titane':'Titane',
 'Machines_a_puces':'Machines à fabriquer les puces','Semences':'Semences','Tungstene':'Tungstène','Phosphates_naturels':'Phosphates naturels','Graphite_naturel':'Graphite naturel',
 'Petrole_brut':'Pétrole brut','Produits_raffines_legers':'Produits pétroliers raffinés légers','Acier_plat':'Acier plat','Principes_actifs':'Principes actifs de médicaments',
 'Engrais_azotes':'Engrais azotés','Aluminium_brut':'Aluminium brut','Electricite':'Électricité','Verre_plat':'Verre plat','Ciment_et_chaux':'Ciment et chaux',
 'Reactifs_traitement_eau':'Réactifs de traitement de l’eau','Granulats_et_pierre':'Granulats et pierre','Munitions_et_poudres':'Munitions et poudres',
 'Engrais_phosphates':'Engrais phosphatés','Magnesium':'Magnésium','Lithium':'Lithium','Cobalt':'Cobalt','Satellites_et_lanceurs':'Satellites et lanceurs'
};
const DEP_UE=new Set('AT BE BG HR CY CZ DK EE FI FR DE GR EL HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
const DEP_NOMS={TW:'Taïwan',KR:'Corée du Sud',KP:'Corée du Nord',RU:'Russie',IR:'Iran',SY:'Syrie',VE:'Venezuela',BO:'Bolivie',TZ:'Tanzanie',LA:'Laos',
 MD:'Moldavie',VN:'Viêt Nam',GB:'Royaume-Uni',US:'États-Unis',CD:'République démocratique du Congo',CG:'Congo',PS:'Palestine',VA:'Vatican',FM:'Micronésie',
 MK:'Macédoine du Nord',XS:'Serbie',XK:'Kosovo',XC:'Ceuta',XL:'Melilla',HK:'Hong Kong',MO:'Macao',CZ:'Tchéquie',EL:'Grèce',
 QP:'Haute mer',QQ:'Provisions de bord',QR:'Provisions de bord (Union)',QS:'Provisions de bord (hors Union)',QU:'Pays non déterminés',QV:'Pays non déterminés (Union)',
 QW:'Pays non déterminés (hors Union)',QX:'Pays non déterminés (raisons commerciales)',QY:'Pays non déterminés (secret)',QZ:'Pays non déterminés (secret)'};
const DEP_NATURE={
 protection_ue:'mesure qui protège l’Union contre une loi de ce pays : ce n’est pas une sanction',
 restrictions_biens:'restreint le commerce de certains biens : c’est la seule nature de mesure qui peut toucher un approvisionnement',
 embargo_armes:'embargo sur les armes : ne touche pas les autres biens',
 restrictions_financieres:'restrictions financières, d’investissement ou de services, sans biens',
 personnes_avoirs:'vise des personnes ou des entités (gel d’avoirs, interdiction de séjour), pas le commerce du pays'};

/* Six signaux, seuils du tableau de bord (M8_TABLEAU_BORD_DEPENDANCES_2024) par defaut. */
const DEP_SIGNAUX=[
 {cle:'concentration',lib:'un seul pays hors Union fournit plus de',col:'part_hors_ue_pct',sens:'>',seuil:50,unite:'% des achats'},
 {cle:'offre',lib:'pays font 80 % des exportations mondiales : au plus',col:'pays_pour_80_pct',sens:'<=',seuil:2,unite:'pays'},
 {cle:'alternatives',lib:'le reste du monde (hors premier vendeur) vend moins de',col:'couverture_alternatives',sens:'<',seuil:10,unite:'fois le besoin français'},
 {cle:'malacca',lib:'passe par le détroit de Malacca : plus de',col:'part_malacca_pct',sens:'>',seuil:40,unite:'% des achats'},
 {cle:'ormuz',lib:'passe par le détroit d’Ormuz : plus de',col:'part_ormuz_pct',sens:'>',seuil:25,unite:'% des achats'},
 {cle:'poids',lib:'la France pèse chez son premier fournisseur moins de',col:'part_france_chez_fournisseur_pct',sens:'<',seuil:1,unite:'% de ses ventes'}
];

function depNf(x,d){return (x==null||!isFinite(x))?'—':x.toLocaleString('fr-FR',{minimumFractionDigits:d||0,maximumFractionDigits:d||0});}
function depMeur(eur){const m=eur/1e6;return depNf(m,m<100?1:0)+' M€';}
function depPct(x){return depNf(x,x<10?1:0)+' %';}
function depEl(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}
function depFamille(c){return DEP_FAMILLES[c]||String(c).replace(/_/g,' ');}
function depTable(D,k){const F=D[k];if(!F||!F.txt)return null;const c=corps(F.txt);return {h:c.head,r:c.rows,ix:n=>c.head.indexOf(n)};}

/* Tout ce que les fichiers disent, rassemble une fois par page. */
function depModele(D){
 if(D._dep)return D._dep;
 const M={noms:{},bord:{},fournisseurs:{},produits:{},offre:{},miroir:{},maritime:{},synthese:{},regimes:{}};
 const pa=depTable(D,'axesPays');
 if(pa)for(const r of pa.r){const l=String(r[pa.ix('libelle')]||'').replace(/\s*\(.*$/,'').trim();if(l)M.noms[r[pa.ix('code')]]=l;}
 const fr=depTable(D,'paysFr');
 if(fr)for(const r of fr.r){const l=r[fr.ix('libelle_fr')];if(l)M.noms[r[fr.ix('iso2')]]=l;}
 Object.assign(M.noms,DEP_NOMS);
 const b=depTable(D,'bord');
 if(b)for(const r of b.r){const o={};b.h.forEach((c,i)=>{o[c]=c==='famille'||c==='premier_hors_ue'||c==='alertes'?r[i]:num(r[i]);});M.bord[r[b.ix('famille')]]=o;}
 const f=depTable(D,'familles');
 if(f){const iA=f.ix('annee'),iC=f.ix('code'),iP=f.ix('code2'),iV=f.ix('valeur');let an='';
  for(const r of f.r)if(r[iA]>an)an=r[iA];
  for(const r of f.r){if(r[iA]!==an)continue;const v=num(r[iV]);if(v==null)continue;(M.fournisseurs[r[iC]]=M.fournisseurs[r[iC]]||[]).push({pays:r[iP],v:v});}
  for(const k in M.fournisseurs)M.fournisseurs[k].sort((a,b)=>b.v-a.v);M.anImport=an;}
 const s=depTable(D,'substitution');
 if(s)for(const r of s.r){let fam=r[s.ix('famille')];if(fam==='Tourteaux_de_soja')fam='Soja_et_tourteaux';
  (M.produits[fam]=M.produits[fam]||[]).push({code:r[s.ix('produit')],imp:num(r[s.ix('importations_france_USD')])||0,part1:num(r[s.ix('part_premier_exportateur_pct')]),p80:num(r[s.ix('pays_pour_80_pct')]),couv:num(r[s.ix('couverture_alternatives')])});}
 for(const k in M.produits)M.produits[k].sort((a,b)=>b.imp-a.imp);
 const o=depTable(D,'offre');
 if(o){const iC=o.ix('code'),iP=o.ix('code2'),iV=o.ix('valeur');
  for(const r of o.r){const v=num(r[iV]);if(v==null)continue;const x=M.offre[r[iC]]=M.offre[r[iC]]||{monde:null,pays:[]};if(r[iP]==='MONDE')x.monde=v;else x.pays.push({pays:r[iP],v:v});}
  for(const k in M.offre){const x=M.offre[k];x.pays.sort((a,b)=>b.v-a.v);if(!x.monde)x.monde=x.pays.reduce((a,b)=>a+b.v,0);}}
 const mi=depTable(D,'miroir');
 if(mi){const iC=mi.ix('code'),iP=mi.ix('code2'),iG=mi.ix('grandeur'),iV=mi.ix('valeur');
  for(const r of mi.r){const m=/^(.*)_(\d{6})$/.exec(r[iC]);if(!m)continue;const x=M.miroir[r[iC]]=M.miroir[r[iC]]||{fournisseur:m[1].replace(/_/g,' '),produit:m[2],monde:null,clients:[]};
   const v=num(r[iV]);if(v==null)continue;if(r[iG]==='exportations_monde')x.monde=v;else x.clients.push({pays:r[iP],v:v});}
  for(const k in M.miroir)M.miroir[k].clients.sort((a,b)=>b.v-a.v);}
 const ma=depTable(D,'maritime');
 if(ma)for(const r of ma.r)M.maritime[r[ma.ix('famille')]]={malacca:num(r[ma.ix('part_malacca_pct')]),ormuz:num(r[ma.ix('part_ormuz_pct')]),sans:num(r[ma.ix('part_sans_passage_pct')])};
 const sy=depTable(D,'synthese');
 if(sy)for(const r of sy.r)M.synthese[r[sy.ix('famille')]]={droit:num(r[sy.ix('droit_douane_moyen_pct')])};
 const rg=depTable(D,'sanctions');
 if(rg)for(const r of rg.r){const c=r[rg.ix('code_pays')];(M.regimes[c]=M.regimes[c]||[]).push({fr:r[rg.ix('intitule_fr')]||r[rg.ix('intitule')],en:r[rg.ix('intitule')],nature:r[rg.ix('nature')]||'',autorite:r[rg.ix('autorite')],date:r[rg.ix('derniere_modification')]});}
 D._dep=M;return M;
}
function depNom(M,c){return M.noms[c]||c;}

/* Le produit de reference d'une famille : celui que la France importe le plus. */
function depProduit(M,fam){const l=M.produits[fam];return l&&l.length?l[0]:null;}
function depPremierMonde(M,fam){const p=depProduit(M,fam);const x=p&&M.offre[p.code];if(!x||!x.pays.length)return null;return {pays:x.pays[0].pays,part:100*x.pays[0].v/x.monde};}

function depSignaux(b,reg){
 const out=[];let mesures=0;
 for(const s of DEP_SIGNAUX){
  if(!reg[s.cle].actif)continue;
  const v=b[s.col];if(v==null||!isFinite(v))continue;mesures++;
  const t=reg[s.cle].seuil;
  if((s.sens==='>'&&v>t)||(s.sens==='<'&&v<t)||(s.sens==='<='&&v<=t))out.push(s.cle);
 }
 return {liste:out,mesures:mesures};
}

/* Une famille en phrases : ce qui a declenche un signal d'abord, puis les reperes. */
function depPhrases(M,fam,b,sig,complet){
 /* complet : la fiche dit tout ; le classement ne dit que ce qui a declenche un signal. */
 const ph=[],on=k=>sig.liste.indexOf(k)>=0,dire=k=>complet||on(k);
 const four=M.fournisseurs[fam]||[];const tot=four.reduce((a,x)=>a+x.v,0);
 if(b.premier_hors_ue&&dire('concentration'))ph.push((on('concentration')?'Un seul pays hors Union, ':'Premier fournisseur hors Union : ')+depNom(M,b.premier_hors_ue)+(on('concentration')?', fournit ':', ')+depPct(b.part_hors_ue_pct)+' de nos achats'+(on('concentration')?'.':'.'));
 if(complet&&tot>0){const ue=four.filter(x=>DEP_UE.has(x.pays)).reduce((a,x)=>a+x.v,0);ph.push('Les pays de l’Union fournissent '+depPct(100*ue/tot)+' de nos achats, mais un pays européen peut n’être qu’un point d’entrée pour une marchandise produite ailleurs.');}
 const pm=depPremierMonde(M,fam);
 if(b.pays_pour_80_pct!=null&&dire('offre'))ph.push((on('offre')?'L’offre mondiale tient à très peu de pays : ':'Offre mondiale : ')+depNf(b.pays_pour_80_pct)+' pays font 80 % des exportations'+(pm?' ; le premier, '+depNom(M,pm.pays)+', en fait '+depPct(pm.part):'')+'.');
 if(b.couverture_alternatives!=null&&dire('alternatives'))ph.push((on('alternatives')?'Les alternatives sont minces : ':'Alternatives : ')+'hors le premier vendeur, le reste du monde vend '+depNf(b.couverture_alternatives,1)+' fois ce que la France achète.');
 if(on('malacca'))ph.push(depPct(b.part_malacca_pct)+' de nos achats passent par le détroit de Malacca.');
 if(on('ormuz'))ph.push(depPct(b.part_ormuz_pct)+' de nos achats passent par le détroit d’Ormuz, sans route de rechange par la mer.');
 if(b.part_france_chez_fournisseur_pct!=null&&dire('poids'))ph.push((on('poids')?'La France est un petit client : ':'Poids chez le fournisseur : ')+'elle pèse '+depNf(b.part_france_chez_fournisseur_pct,2)+' % des ventes de son premier fournisseur'+(on('poids')?', et ne serait pas servie en premier en cas de pénurie.':'.'));
 if(!ph.length)ph.push('Aucun critère ne dépasse son seuil avec la règle choisie.');
 return ph;
}

function depReglage(){const r={};for(const s of DEP_SIGNAUX)r[s.cle]={actif:true,seuil:s.seuil};r.minimum=100;return r;}

function pDependances(zone,cfg,D){
 const sh=panneauShell(zone,cfg.titre,cfg.quoi);
 const M=depModele(D);
 if(!Object.keys(M.bord).length){sh.corps.innerHTML='<p class="note">Tableau de bord des dépendances absent du dépôt.</p>';return;}
 const reg=depReglage();
 const det=depEl('details',null,'src depRegle');det.append(depEl('summary','Régler la règle de classement'));
 const aide=depEl('p','Chaque famille reçoit un signal par critère qui dépasse son seuil. Elles sont classées par nombre de signaux, puis par montant importé. Les seuils par défaut sont ceux du tableau de bord du dépôt : ronds, choisis pour être lisibles, discutables. Les changer change le classement.','agPetit');
 det.append(aide);
 const grille=depEl('div',null,'depGrille');
 for(const s of DEP_SIGNAUX){
  const l=depEl('label',null,'depLigne');const c=depEl('input');c.type='checkbox';c.checked=true;
  const i=depEl('input');i.type='number';i.value=s.seuil;i.step='any';i.className='depSeuil';
  l.append(c,document.createTextNode(' '+s.lib.charAt(0).toUpperCase()+s.lib.slice(1)+' '),i,document.createTextNode(' '+s.unite));
  c.onchange=()=>{reg[s.cle].actif=c.checked;maj();};i.onchange=()=>{const v=Number(String(i.value).replace(',','.'));if(isFinite(v)){reg[s.cle].seuil=v;maj();}};
  grille.append(l);
 }
 const lm=depEl('label',null,'depLigne');const im=depEl('input');im.type='number';im.value=reg.minimum;im.min=0;im.step='any';im.className='depSeuil';
 lm.append(document.createTextNode('Ne retenir que les familles importées pour plus de '),im,document.createTextNode(' M€'));
 im.onchange=()=>{const v=Number(String(im.value).replace(',','.'));if(isFinite(v)&&v>=0){reg.minimum=v;maj();}};
 grille.append(lm);det.append(grille);
 const liste=depEl('ol',null,'depListe');
 const pied=depEl('p','','metaC');
 sh.corps.append(liste,det,pied);
 function maj(){
  liste.replaceChildren();
  const L=Object.keys(M.bord).map(fam=>{const b=M.bord[fam];return {fam,b,sig:depSignaux(b,reg)};})
   .filter(x=>(x.b.valeur_importee_EUR||0)>=reg.minimum*1e6)
   .sort((a,b)=>b.sig.liste.length-a.sig.liste.length||(b.b.valeur_importee_EUR||0)-(a.b.valeur_importee_EUR||0));
  L.slice(0,10).forEach(function(x){
   const li=depEl('li',null,'depItem');
   const t=depEl('div',null,'depTete');
   t.append(depEl('strong',depFamille(x.fam)),depEl('span',depMeur(x.b.valeur_importee_EUR||0)+' importés en '+(M.anImport||'2024'),'depMontant'),
    depEl('span',x.sig.liste.length+(x.sig.liste.length>1?' signaux':' signal')+' sur '+x.sig.mesures+' mesuré'+(x.sig.mesures>1?'s':''),'chip'+(x.sig.liste.length>=3?' rouge':'')));
   const voir=depEl('button','Voir la fiche','lienbtn');voir.type='button';
   voir.onclick=()=>{document.dispatchEvent(new CustomEvent('dep:fiche',{detail:x.fam}));};
   t.append(voir);
   const p=depEl('p',depPhrases(M,x.fam,x.b,x.sig,false).join(' '),'depTexte');
   li.append(t,p);liste.append(li);
  });
  const actifs=DEP_SIGNAUX.filter(s=>reg[s.cle].actif).map(s=>s.lib+' '+depNf(reg[s.cle].seuil,reg[s.cle].seuil%1?1:0)+' '+s.unite);
  pied.textContent='Règle appliquée : un signal quand '+actifs.join(' ; ')+'. Classement par nombre de signaux, puis par montant importé'+(reg.minimum>0?', parmi les familles importées pour plus de '+depNf(reg.minimum,0)+' M€':'')+'. '+L.length+' familles retenues sur '+Object.keys(M.bord).length+'. Une mesure absente n’est pas une absence de risque : le compte dit sur combien de critères chaque famille a pu être mesurée. Sources : douanes de l’Union (Comext, importations françaises de 2024), Nations unies (Comtrade, 2023) ; assemblage du dépôt, M8_TABLEAU_BORD_DEPENDANCES_2024.';
 }
 maj();
}

function pFicheFamille(zone,cfg,D){
 const sh=panneauShell(zone,cfg.titre,cfg.quoi);
 const M=depModele(D);
 const fams=Object.keys(M.bord).sort((a,b)=>depFamille(a).localeCompare(depFamille(b),'fr'));
 if(!fams.length){sh.corps.innerHTML='<p class="note">Données absentes.</p>';return;}
 const l=depEl('label','Famille');const sel=depEl('select');
 fams.forEach(f=>{const o=depEl('option',depFamille(f));o.value=f;sel.append(o);});
 l.append(sel);const barre=depEl('div',null,'filtres');barre.append(l);
 const fiche=depEl('div',null,'depFiche');
 sh.corps.append(barre,fiche);
 const reg=depReglage();
 function tableau(lignes,entetes,droite){
  const t=depEl('table',null,'simTab');const tr=depEl('tr');entetes.forEach((x,i)=>{const th=depEl('th',x);if(droite&&droite.indexOf(i)>=0)th.style.textAlign='right';tr.append(th);});t.append(tr);
  for(const ln of lignes){const r=depEl('tr');ln.forEach((x,i)=>{const td=depEl('td',x);if(droite&&droite.indexOf(i)>=0)td.style.textAlign='right';r.append(td);});t.append(r);}
  const w=depEl('div');w.style.overflowX='auto';w.append(t);return w;
 }
 function bloc(titre,source){const b=depEl('div',null,'depBloc');b.append(depEl('h3',titre,'simH'));if(source)b._src=source;return b;}
 function src(b,t){b.append(depEl('p',t,'metaC'));}
 function montrer(fam){
  sel.value=fam;fiche.replaceChildren();
  const b=M.bord[fam]||{},sig=depSignaux(b,reg);
  /* En bref */
  const bref=bloc('En bref');const ul=depEl('ul',null,'simBref');
  depPhrases(M,fam,b,sig,true).forEach(t=>ul.append(depEl('li',t)));
  bref.append(depEl('p',depFamille(fam)+' : '+depMeur(b.valeur_importee_EUR||0)+' importés en '+(M.anImport||'2024')+' ; '+sig.liste.length+(sig.liste.length>1?' signaux':' signal')+' de dépendance sur '+sig.mesures+' critères mesurés (règle par défaut).','depTexte'),ul);
  fiche.append(bref);
  /* Qui fournit */
  const four=M.fournisseurs[fam]||[];const tot=four.reduce((a,x)=>a+x.v,0);
  const qf=bloc('Qui fournit la France ('+(M.anImport||'2024')+')');
  if(four.length){
   qf.append(tableau(four.slice(0,8).map((x,i)=>[String(i+1),depNom(M,x.pays),DEP_UE.has(x.pays)?'Union':'hors Union',depMeur(x.v),depPct(100*x.v/tot)]),['','Pays','','Montant','Part'],[3,4]));
   src(qf,four.length+' pays fournisseurs au total. Pays déclaré par la douane : origine ou provenance selon les cas, pas forcément le pays producteur. Source : Eurostat, Comext, importations françaises de '+(M.anImport||'2024')+' (M8_DEPENDANCES_FAMILLES_2024).');
  }else qf.append(depEl('p','Aucune importation servie par la source pour cette famille.','agPetit'));
  fiche.append(qf);
  /* Qui vend au monde */
  const prods=M.produits[fam]||[];
  const qm=bloc('Qui d’autre pourrait fournir : les exportateurs mondiaux (2023)');
  if(prods.length){
   prods.slice(0,2).forEach(function(p){
    const x=M.offre[p.code];if(!x||!x.pays.length)return;
    const nosF=new Set(four.slice(0,5).map(y=>y.pays));
    qm.append(depEl('p','Produit '+p.code+(prods.length>1?' ('+(p===prods[0]?'celui que la France importe le plus':'autre produit de la famille')+')':'')+' : '+(p.p80!=null?depNf(p.p80)+' pays font 80 % des exportations mondiales':'')+(p.couv!=null?' ; hors le premier vendeur, le reste du monde vend '+depNf(p.couv,1)+' fois ce que la France achète.':'.'),'depTexte'));
    qm.append(tableau(x.pays.slice(0,8).map((y,i)=>[String(i+1),depNom(M,y.pays)+(nosF.has(y.pays)?' (déjà parmi nos fournisseurs)':''),depPct(100*y.v/x.monde)]),['','Pays exportateur','Part des exportations mondiales'],[2]));
   });
   src(qm,'Exportations, pas production : un pays peut exporter ce qu’il raffine ou assemble. Une couverture arithmétique n’est pas une capacité réelle : les autres vendeurs ont déjà leurs clients. Source : Nations unies, Comtrade, 2023 (M8_OFFRE_MONDIALE_2023, M8_SUBSTITUTION_2024).');
  }else qm.append(depEl('p','Offre mondiale non extraite pour cette famille.','agPetit'));
  fiche.append(qm);
  /* Par ou ca passe */
  const mr=M.maritime[fam];
  if(mr){const qp=bloc('Par où passent les livraisons');
   qp.append(tableau([['Détroit de Malacca',depPct(mr.malacca||0)],['Détroit d’Ormuz',depPct(mr.ormuz||0)],['Sans détroit contraignant (Europe, Afrique du Nord, Amériques, voie terrestre)',depPct(mr.sans||0)]],['Passage','Part des achats'],[1]));
   src(qp,'Déduction géographique, pas une mesure : chaque pays fournisseur est rattaché au passage qu’il emprunte pour livrer l’Europe (M8_ROUTES_MARITIMES). Source : M8_EXPOSITION_MARITIME_2024.');fiche.append(qp);}
  /* Poids chez le fournisseur */
  const mir=Object.entries(M.miroir).filter(([k,x])=>k!=='Taiwan_854231'&&prods.some(p=>p.code===x.produit)&&x.monde).map(([k,x])=>x);
  if(b.part_france_chez_fournisseur_pct!=null&&b.premier_hors_ue){const qb=bloc('Ce que pèse la France chez son premier fournisseur hors Union (2023)');
   qb.append(depEl('p','La France pèse '+depNf(b.part_france_chez_fournisseur_pct,2)+' % des ventes au monde de '+depNom(M,b.premier_hors_ue)+', pour le produit de la famille qu’elle importe le plus.'+(b.part_france_chez_fournisseur_pct<1?' C’est un client marginal : il n’a pas de levier sur ce fournisseur.':'')));
   src(qb,'Ventes du fournisseur à la France divisées par ses ventes au monde, déclarées par lui ; pour Taïwan, l’Algérie et la Russie, qui ne déclarent pas, mesure en miroir. Source : Nations unies, Comtrade, 2023, consulté le 23/12/2026 (M8_TABLEAU_BORD_DEPENDANCES_2024).');fiche.append(qb);}
  if(mir.length){const qw=bloc('Les clients de quelques fournisseurs (2023)');
   qw.append(tableau(mir.map(x=>{const fr=x.clients.find(c=>c.pays==='FR');const rang=fr?x.clients.indexOf(fr)+1:null;
    return [x.fournisseur,x.produit,fr?depNf(100*fr.v/x.monde,2)+' %':'moins que le 25e client',rang?rang+'e client':'—',x.clients[0]?depNom(M,x.clients[0].pays):'—'];}),['Fournisseur','Produit','Part de la France dans ses ventes','Rang de la France','Premier client'],[2,3]));
   src(qw,'Déclarations du pays exportateur (données miroir), en dollars : ne pas les additionner aux douanes françaises. Source : Nations unies, Comtrade, 2023 (M8_MIROIR_FOURNISSEURS_2023).');fiche.append(qw);}
  /* Droit de douane */
  const sy=M.synthese[fam];
  if(sy&&sy.droit!=null){const qd=bloc('Droit de douane de l’Union');qd.append(depEl('p','Droit moyen appliqué par l’Union aux pays sans accord : '+depNf(sy.droit,2)+' % (moyenne simple des codes à six chiffres de la famille).','depTexte'));src(qd,'Source : M8_SYNTHESE_DEPENDANCES_2024, d’après M8_DROITS_DOUANE_HS6_2023.');fiche.append(qd);}
  /* Mesures de l'Union */
  const horsUE=four.filter(x=>!DEP_UE.has(x.pays)&&!/^Q/.test(x.pays)).slice(0,5);
  const qs=bloc('Mesures de l’Union visant ses fournisseurs hors Union');
  const lignes=[];
  horsUE.forEach(function(x){const rs=M.regimes[x.pays]||[];
   if(!rs.length)lignes.push([depNom(M,x.pays),'aucun régime européen','—']);
   rs.forEach(r=>lignes.push([depNom(M,x.pays),r.fr,DEP_NATURE[r.nature]||r.nature||'—']));});
  if(lignes.length){qs.append(tableau(lignes,['Pays','Régime (traduction ; l’intitulé officiel est dans le tableau détaillé)','Ce qu’il touche']));
   src(qs,'Seuls les régimes qui restreignent des biens peuvent gêner un approvisionnement ; les autres visent des personnes ou les armes. Sanctions américaines et britanniques non couvertes. Source : Union européenne, EU Sanctions Map, extrait le 04/08/2026 (M8_SANCTIONS_REGIMES).');}
  else qs.append(depEl('p','Aucun fournisseur hors Union.','agPetit'));
  fiche.append(qs);
  /* Liens */
  if(horsUE.length){const ql=bloc('Le rapport de force avec ces pays');const p=depEl('p',null,'depTexte');p.append(document.createTextNode('Ce que la France échange, doit et détient avec chacun : '));
   horsUE.forEach((x,i)=>{const a=depEl('a',depNom(M,x.pays));a.href='commerce.html#pays='+x.pays;p.append(a);if(i<horsUE.length-1)p.append(document.createTextNode(', '));});
   p.append(document.createTextNode(' (page Échanges et pays, fiche du pays).'));ql.append(p);fiche.append(ql);}
 }
 sel.onchange=()=>montrer(sel.value);
 document.addEventListener('dep:fiche',e=>{montrer(e.detail);sh.sec.scrollIntoView({behavior:'smooth'});});
 const premier=Object.keys(M.bord).map(f=>({f,n:depSignaux(M.bord[f],reg).liste.length,v:M.bord[f].valeur_importee_EUR||0})).sort((a,b)=>b.n-a.n||b.v-a.v)[0];
 montrer(premier?premier.f:fams[0]);
}

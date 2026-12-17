'use strict';
/* SUIVI-ECO - l'agent Eco, page agent.html (entree Agent et simulation). L'IA (API Claude
   d'Anthropic) recoit le CATALOGUE du depot et la liste des fichiers de la
   page ouverte, choisit les fichiers utiles et les fait lire par la page avec
   la cle GitHub deja saisie. Depuis le 17/12/2026, il calcule aussi : l'outil
   calculer charge les fichiers demandes dans un moteur DuckDB qui tourne dans
   le navigateur, les memes donnees que la base du depot, lues a l'instant.
   Reserve au proprietaire : le bouton n'apparait
   que si la cle GitHub est la sienne. La cle Claude reste dans l'onglet
   (sessionStorage), ou dans le navigateur si on le demande. */
(function(){
const PROPRIETAIRE=307787697;
const MODELES=[['claude-sonnet-5-5','Claude Sonnet 5.5 (rapide, moins cher)'],['claude-opus-5-5','Claude Opus 5.5 (plus fin, plus cher)']];
const MAX_TOURS=14;
const A={messages:[],catalogue:null,occupe:false,jetons:{lus:0,cache:0,ecrits:0},csv:new Map()};

function n(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}
function cleClaude(){const v=(sessionStorage.getItem('se_cle_claude')||localStorage.getItem('se_cle_claude')||'').replace(/[^\x21-\x7E]/g,'');return /^sk-ant-/.test(v)?v:'';}

const OUTILS=[
 {name:'lire_fichier',
  description:"Lit un fichier de séries du dépôt (ECO/series/*.csv, format long : annee ; periode ; code ; niveau ; grandeur ; vue ; valeur ; unite). Rend l'en-tête (source, millésime, avertissements), les valeurs distinctes des colonnes descriptives et les lignes qui passent les filtres. Filtrer pour rester sous la limite de lignes.",
  input_schema:{type:'object',properties:{
   chemin:{type:'string',description:'Chemin complet, ex. ECO/series/M7_DETTE_DETENTEURS_1995-2025.csv'},
   filtres:{type:'object',description:'Égalités exactes colonne -> valeur, ex. {"code":"S2"}. Une valeur peut être une liste de valeurs acceptées.',additionalProperties:true},
   depuis:{type:'string',description:'Année minimale incluse'},
   jusqua:{type:'string',description:'Année maximale incluse'},
   max_lignes:{type:'integer',description:'Lignes rendues au plus (défaut 150, plafond 600)'}},
   required:['chemin']}},
 {name:'lire_document',
  description:"Lit un document texte du dépôt : notes datées (ECO/notes/), études (ECO/etudes/), savoir (ECO/savoir/ : PLAN.md, CONVENTIONS_SERIES.md, COUVERTURE_INDICATEURS.csv...), journal (ECO/journal/JOURNAL.md), actualisation (ECO/actualisation/). Rend au plus 40 000 caractères.",
  input_schema:{type:'object',properties:{chemin:{type:'string'},depuis_caractere:{type:'integer'}},required:['chemin']}},
 {name:'calculer',
  description:"Calcule avec une requête SQL (dialecte DuckDB) sur des fichiers de séries du dépôt, chargés dans ce navigateur : les mêmes données que la base du dépôt, lues à l'instant. À utiliser pour TOUT calcul : rapport, part, évolution, somme, moyenne, écart, comparaison entre fichiers. Chaque fichier demandé devient une table nommée d'après son nom en minuscules, sans .csv (ECO/series/M4_COMPTE_MENAGES.csv donne m4_compte_menages). Toutes les colonnes sont du texte sauf valeur (et facteur dans unites), qui sont des nombres ; annee est du texte ('2020') : comparer en texte ou convertir avec CAST. La table unites (ECO/savoir/UNITES.csv : unite, libelle, dimension, unite_base, facteur) est toujours chargée : pour rapprocher deux unités, joindre sur unite et multiplier valeur par facteur (un nombre), et ne rapprocher que deux unités de même dimension. Lis d'abord le fichier avec lire_fichier (en-tête, colonnes, codes, avertissements) avant de calculer dessus. Une seule requête SELECT (ou WITH … SELECT) ; 200 lignes rendues au plus.",
  input_schema:{type:'object',properties:{
   fichiers:{type:'array',items:{type:'string'},description:'Chemins complets des fichiers à charger, ex. ["ECO/series/M4_COMPTE_MENAGES.csv"] ; dix au plus'},
   requete:{type:'string',description:'La requête SELECT'}},
   required:['fichiers','requete']}},
 {name:'lister_fichiers',
  description:"Liste les fichiers d'un dossier du dépôt (ECO/series, ECO/notes, ECO/etudes, ECO/savoir, ECO/journal).",
  input_schema:{type:'object',properties:{dossier:{type:'string'}},required:['dossier']}}
];

function consignes(){
 return "Tu es l'agent Eco, assistant d'analyse économique du site SUIVI-ECO. Tu réponds à son propriétaire, en français courant, en le tutoyant.\n"+
 "Règles impératives :\n"+
 "1. La réponse d'abord, en une ou deux phrases ; puis les éléments qui la fondent. Pas plus long que nécessaire.\n"+
 "2. Zéro chiffre inventé. Tu ne cites un chiffre que si tu l'as lu dans un fichier du dépôt pendant cette conversation, avec les outils. Sinon tu écris « non trouvé au dépôt ». Tes connaissances générales ne fournissent aucun chiffre.\n"+
 "3. Chaque chiffre porte entre parenthèses son fichier, sa source (producteur) et sa période ; le millésime ou la date d'extraction quand l'en-tête la donne.\n"+
 "4. Un rapport, une part, une évolution, une somme ou une moyenne se calcule avec l'outil calculer, jamais de tête. Tu le marques « calculé », avec ses termes et ses fichiers.\n"+
 "5. Repère les fichiers dans le CATALOGUE avant de les lire, et lis toujours l'en-tête : il porte les avertissements (ruptures, totaux à ne pas sommer, unités).\n"+
 "6. Ne somme jamais un code et un code qu'il contient.\n"+
 "7. Si la question dépasse ce que le dépôt contient, dis ce qui manque et dans quel module du PLAN il devrait se trouver.\n"+
 "8. Texte simple : paragraphes courts, tirets si utile, ni tableau ni titre.\n"+
 "Date du jour : "+new Date().toLocaleDateString('fr-FR')+".";
}

function verifierChemin(c,motif){if(!motif.test(c)||c.includes('..'))throw Error('Chemin non autorisé : '+c);}

async function lireCSV(chemin){
 verifierChemin(chemin,/^ECO\/series\/[A-Za-z0-9_\-.]+\.csv$/);
 if(!A.csv.has(chemin)){
  const p=ghTexte(chemin).then(function(t){
   const L=t.replace(/^﻿/,'').split(/\r?\n/);
   const meta=L.filter(l=>l.startsWith('#')).join('\n');
   const corps=L.filter(l=>l.trim()&&!l.startsWith('#'));
   const cols=(corps.shift()||'').split(';');
   const rows=corps.map(l=>{const v=l.split(';');const o={};cols.forEach((k,i)=>o[k]=v[i]===undefined?'':v[i]);return o;});
   return {cols,rows,meta};
  });
  A.csv.set(chemin,p);p.catch(()=>A.csv.delete(chemin));
 }
 return A.csv.get(chemin);
}

/* ---------- calcul : DuckDB dans le navigateur (17/12/2026) ----------
   Le moteur se charge au premier calcul depuis jsdelivr, version figee. Les
   fichiers viennent du depot par la cle GitHub, comme pour lire_fichier ; rien
   n'est envoye ailleurs que chez Anthropic (le resultat, comme un extrait lu). */
const DUCK='https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@1.32.0';
let moteur=null;
function ouvrirMoteur(){
 if(!moteur){
  moteur=(async function(){
   const duckdb=await import(DUCK+'/+esm');
   const d=DUCK+'/dist/';
   const b=await duckdb.selectBundle({mvp:{mainModule:d+'duckdb-mvp.wasm',mainWorker:d+'duckdb-browser-mvp.worker.js'},eh:{mainModule:d+'duckdb-eh.wasm',mainWorker:d+'duckdb-browser-eh.worker.js'}});
   const url=URL.createObjectURL(new Blob(['importScripts("'+b.mainWorker+'");'],{type:'text/javascript'}));
   const db=new duckdb.AsyncDuckDB(new duckdb.VoidLogger(),new Worker(url));
   await db.instantiate(b.mainModule,b.pthreadWorker);
   URL.revokeObjectURL(url);
   return {db:db,conn:await db.connect(),tables:new Map()};
  })();
  moteur.catch(function(){moteur=null;});
 }
 return moteur;
}
function nomTable(chemin){return chemin.split('/').pop().replace(/\.csv$/,'').toLowerCase().replace(/[^a-z0-9]+/g,'_');}
async function chargerTable(M,chemin){
 verifierChemin(chemin,/^ECO\/(series|savoir)\/[A-Za-z0-9_\-.]+\.csv$/);
 const t=nomTable(chemin);
 if(M.tables.has(t))return t;
 const txt=await ghTexte(chemin);
 const corps=txt.replace(/^\ufeff/,'').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).join('\n')+'\n';
 await M.db.registerFileText(t+'.csv',corps);
 await M.conn.query("CREATE OR REPLACE TABLE "+t+" AS SELECT * FROM read_csv('"+t+".csv', delim=';', header=true, all_varchar=true, quote='\"')");
 const cols=(await M.conn.query("SELECT column_name FROM information_schema.columns WHERE table_name='"+t+"' ORDER BY ordinal_position")).toArray().map(r=>String(r.column_name));
 for(const nb of ['valeur','facteur'])if(cols.indexOf(nb)>=0)await M.conn.query('CREATE OR REPLACE TABLE '+t+' AS SELECT * REPLACE (TRY_CAST('+nb+' AS DOUBLE) AS '+nb+') FROM '+t);
 M.tables.set(t,{chemin:chemin,cols:cols});
 return t;
}
/* Une requete de calcul lit, elle n'ecrit pas et ne sort pas du navigateur. */
function requeteSure(q){
 const s=String(q||'').trim().replace(/;\s*$/,'');
 if(!/^(select|with)\b/i.test(s))throw Error('Seule une requête SELECT (ou WITH … SELECT) est permise.');
 if(s.indexOf(';')>=0)throw Error('Une seule requête à la fois.');
 if(/:\/\/|\b(read_\w+|copy|attach|detach|install|load|export|import|pragma|set|call|create|insert|update|delete|drop|alter|glob|sniff_csv|parquet_\w+|query_table|getenv)\b/i.test(s))throw Error('Fonction ou commande non permise dans une requête de calcul.');
 return s;
}
function valeurTexte(v){
 if(v==null)return '';
 if(typeof v==='bigint')return v.toString();
 if(typeof v==='number')return Number.isInteger(v)?String(v):String(+v.toPrecision(10));
 return String(v);
}
async function calculer(arg){
 const liste=Array.isArray(arg.fichiers)?arg.fichiers.map(String):[];
 if(liste.length>10)throw Error('Dix fichiers au plus par calcul.');
 const q=requeteSure(arg.requete);
 const M=await ouvrirMoteur();
 await chargerTable(M,'ECO/savoir/UNITES.csv');
 const charges=[];
 for(const c of liste){const t=await chargerTable(M,c);charges.push(t+' ('+c+') : '+M.tables.get(t).cols.join(', '));}
 const r=await M.conn.query(q);
 const cols=r.schema.fields.map(f=>f.name),rows=r.toArray();
 const corps=[cols.join(';')].concat(rows.slice(0,200).map(x=>cols.map(c=>valeurTexte(x[c])).join(';'))).join('\n');
 return 'TABLES : '+(charges.join('\n')||'(aucune en plus de unites)')+'\nREQUÊTE : '+q+'\nRÉSULTAT : '+rows.length+' ligne(s)'+(rows.length>200?' ; seules les 200 premières sont rendues':'')+'\n'+corps;
}

function accepte(v,f){return Array.isArray(f)?f.map(String).includes(v):String(f)===v;}

async function outil(nom,arg){
 if(nom==='lister_fichiers'){
  const d=String(arg.dossier||'').replace(/\/$/,'');
  verifierChemin(d,/^ECO\/(series|notes|etudes|savoir|journal|actualisation)$/);
  const l=await ghApi('contents/'+d+'?ref=main');
  return l.filter(f=>f.type==='file').map(f=>f.name).join('\n');
 }
 if(nom==='lire_document'){
  const c=String(arg.chemin||'');
  verifierChemin(c,/^ECO\/(notes|etudes|savoir|journal|actualisation)\/[A-Za-z0-9_\-.]+\.(md|csv|json)$/);
  const t=await ghTexte(c),a=Math.max(0,arg.depuis_caractere|0);
  return t.slice(a,a+40000)+(a+40000<t.length?'\n[… tronqué : '+t.length+' caractères ; rappeler avec depuis_caractere='+(a+40000)+']':'');
 }
 if(nom==='calculer')return calculer(arg);
 if(nom==='lire_fichier'){
  const d=await lireCSV(String(arg.chemin||''));
  const filtres=arg.filtres&&typeof arg.filtres==='object'?arg.filtres:{};
  const inconnues=Object.keys(filtres).filter(k=>!d.cols.includes(k));
  if(inconnues.length)return 'Colonnes inconnues : '+inconnues.join(', ')+'. Colonnes du fichier : '+d.cols.join(', ');
  const max=Math.min(600,Math.max(1,arg.max_lignes|0||150));
  let rows=d.rows.filter(r=>Object.entries(filtres).every(([k,v])=>accepte(r[k],v)));
  if(arg.depuis)rows=rows.filter(r=>!r.annee||r.annee>=String(arg.depuis));
  if(arg.jusqua)rows=rows.filter(r=>!r.annee||r.annee<=String(arg.jusqua));
  const desc=d.cols.filter(k=>/^(code\d*|niveau\d*|grandeur|vue|unite|evenement)$/.test(k));
  const distincts=desc.map(k=>{const v=[...new Set(d.rows.map(r=>r[k]))];return k+' ('+v.length+') : '+v.slice(0,80).join(', ')+(v.length>80?', …':'');}).join('\n');
  const corps=[d.cols.join(';')].concat(rows.slice(0,max).map(r=>d.cols.map(k=>r[k]).join(';'))).join('\n');
  return 'EN-TÊTE :\n'+String(d.meta||'(aucun)').slice(0,4000)+'\n\nVALEURS DISTINCTES :\n'+distincts+
   '\n\nLIGNES : '+rows.length+' passent les filtres'+(rows.length>max?' ; seules les '+max+' premières sont rendues, filtrer davantage':'')+'\n'+corps;
 }
 return 'Outil inconnu.';
}

async function appeler(corps){
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',referrerPolicy:'no-referrer',cache:'no-store',
  headers:{'x-api-key':cleClaude(),'anthropic-version':'2023-06-01','content-type':'application/json','anthropic-dangerous-direct-browser-access':'true'},
  body:JSON.stringify(corps)});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Error('API Claude : '+(j.error&&j.error.message?j.error.message:'HTTP '+r.status));
 return j;
}

const $a=id=>document.getElementById(id);

/* Le modele ecrit parfois du markdown : les **gras** deviennent du gras, les
   # de titre disparaissent. Construit en noeuds DOM, jamais en HTML. */
function afficher(el,texte){
 el.replaceChildren();
 const t=String(texte).replace(/^#+\s*/gm,'');
 for(const part of t.split(/(\*\*[^*\n]+\*\*)/)){
  if(/^\*\*[^*\n]+\*\*$/.test(part))el.append(n('strong',part.slice(2,-2)));
  else if(part)el.append(document.createTextNode(part));
 }
}

async function demander(){
 if(A.occupe)return;
 const q=$a('agQuestion').value.trim();
 if(!q)return;
 if(!cleClaude()){$a('agEtat').textContent='Colle d’abord ta clé d’API Claude.';$a('agReglages').open=true;return;}
 A.occupe=true;$a('agEnvoyer').disabled=true;$a('agEtat').textContent='Lecture du catalogue…';
 const bloc=n('div',null,'agEchange');bloc.append(n('p',q,'agQ'));const rep=n('div','…','agR');const pas=n('div',null,'agPas');bloc.append(pas,rep);
 $a('agFil').prepend(bloc);$a('agQuestion').value='';
 const avant=A.messages.length;
 try{
  if(!A.catalogue)A.catalogue=await ghTexte('ECO/savoir/CATALOGUE.md');
  A.messages.push({role:'user',content:q});
  const systeme=[{type:'text',text:consignes()},{type:'text',text:'CATALOGUE DU DÉPÔT (ECO/savoir/CATALOGUE.md) :\n'+A.catalogue,cache_control:{type:'ephemeral'}}];
  for(let tour=0;tour<MAX_TOURS;tour++){
   $a('agEtat').textContent='L’agent travaille… étape '+(tour+1);
   const j=await appeler({model:$a('agModele').value,max_tokens:4000,system:systeme,tools:OUTILS,messages:A.messages});
   const u=j.usage||{};A.jetons.lus+=(u.input_tokens||0);A.jetons.ecrits+=(u.output_tokens||0);A.jetons.cache+=(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);
   A.messages.push({role:'assistant',content:j.content});
   const textes=(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
   const appels=(j.content||[]).filter(b=>b.type==='tool_use');
   if(!appels.length||j.stop_reason!=='tool_use'){afficher(rep,textes||'(réponse vide)');break;}
   const res=[];
   for(const c of appels){
    const i=c.input||{};
    pas.append(n('p',c.name==='calculer'?'Calcule sur '+(Array.isArray(i.fichiers)?i.fichiers.join(', '):'')+' : '+String(i.requete||'').replace(/\s+/g,' ').slice(0,300):
     (c.name==='lire_fichier'?'Lit ':c.name==='lire_document'?'Lit ':'Liste ')+(i.chemin||i.dossier||'')+(i.filtres?' · '+JSON.stringify(i.filtres):'')));
    let contenu;try{contenu=await outil(c.name,i);}catch(e){contenu='Erreur : '+e.message;}
    res.push({type:'tool_result',tool_use_id:c.id,content:String(contenu)});
   }
   A.messages.push({role:'user',content:res});
   if(tour===MAX_TOURS-1)afficher(rep,(textes?textes+'\n\n':'')+'(Arrêté après '+MAX_TOURS+' étapes : précise la question.)');
  }
  $a('agEtat').textContent='';
 }catch(e){rep.textContent='Échec : '+e.message;$a('agEtat').textContent='';A.messages=A.messages.slice(0,avant);}
 finally{
  A.occupe=false;$a('agEnvoyer').disabled=false;
  $a('agConso').textContent='Sur cette page : '+A.jetons.lus.toLocaleString('fr-FR')+' jetons lus, '+A.jetons.cache.toLocaleString('fr-FR')+' en cache, '+A.jetons.ecrits.toLocaleString('fr-FR')+' écrits.';
 }
}

function installer(){
 const ancre=$a('zone');
 const sec=n('section',null,'panneau agPanneau');
 const tete=n('div',null,'pan-tete');const td=n('div');td.append(n('h2','Poser une question'),n('p','L’agent lit le catalogue du dépôt, ouvre les fichiers utiles, calcule s’il le faut et répond en citant chaque chiffre avec son fichier, sa source et sa période. Ce qu’il n’a pas lu au dépôt, il le dit.'));tete.append(td);
 const reg=n('details',null,'agReglages');reg.id='agReglages';reg.append(n('summary','Réglages : clé d’API Claude et modèle'));
 const lc=n('label','Clé d’API Claude');const ic=n('input');ic.type='password';ic.autocomplete='new-password';ic.name='cle-api-anthropic';ic.setAttribute('data-lpignore','true');ic.spellcheck=false;ic.placeholder=cleClaude()?'Clé en mémoire':'sk-ant-…';lc.append(ic);
 const enr=n('button','Enregistrer la clé','btnPlein');enr.type='button';enr.className='btnPlein agEnr';
 const lg=n('label',null,'case');const cg=n('input');cg.type='checkbox';cg.checked=true;lg.append(cg,document.createTextNode(' Garder la clé dans ce navigateur (à décocher sur un ordinateur partagé)'));
 const ef=n('button','Effacer la clé','lienbtn');ef.type='button';
 const lm=n('label','Modèle');const sm=n('select');sm.id='agModele';for(const [v,l] of MODELES){const o=n('option',l);o.value=v;sm.append(o);}lm.append(sm);
 reg.append(lc,enr,lg,lm,ef,n('p','Les questions et les extraits lus partent chez Anthropic, avec ta clé. Fixe un plafond de dépense mensuel sur console.anthropic.com.','agPetit'));
 const tq=n('textarea');tq.id='agQuestion';tq.rows=3;tq.placeholder='Ex. : quelle part de son revenu disponible les ménages ont-ils épargnée chaque année depuis 2000, et comment cela se compare-t-il à la dette publique rapportée au PIB ?';
 const ligne=n('div',null,'agLigne');
 const env=n('button','Demander','btnPlein');env.id='agEnvoyer';env.type='button';
 const nouv=n('button','Nouvelle conversation','lienbtn');nouv.type='button';
 ligne.append(env,nouv);
 const etat=n('p','','agPetit');etat.id='agEtat';etat.setAttribute('role','status');
 const fil=n('div',null,'agFil');fil.id='agFil';
 const conso=n('p','','agPetit');conso.id='agConso';
 sec.append(tete,reg,tq,ligne,etat,fil,conso);
 ancre.parentNode.insertBefore(sec,ancre.nextSibling);
 if(!cleClaude())reg.open=true;
 const enregistrer=()=>{const v=ic.value.replace(/[^\x21-\x7E]/g,'');if(!v){etat.textContent='Colle d’abord ta clé dans le champ.';return;}
  if(!/^sk-ant-/.test(v)){etat.textContent='Ce n’est pas une clé d’API Claude : elle doit commencer par sk-ant-. Le navigateur a peut-être rempli le champ tout seul ; efface-le et colle ta clé à la main.';return;}
  ic.value='';sessionStorage.removeItem('se_cle_claude');localStorage.removeItem('se_cle_claude');
  (cg.checked?localStorage:sessionStorage).setItem('se_cle_claude',v);ic.placeholder='Clé enregistrée';reg.open=false;etat.textContent='Clé enregistrée. Tu peux poser ta question.';};
 enr.onclick=enregistrer;
 ic.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();enregistrer();}});
 cg.addEventListener('change',()=>{const v=cleClaude();if(!v)return;sessionStorage.removeItem('se_cle_claude');localStorage.removeItem('se_cle_claude');(cg.checked?localStorage:sessionStorage).setItem('se_cle_claude',v);});
 ef.onclick=()=>{sessionStorage.removeItem('se_cle_claude');localStorage.removeItem('se_cle_claude');ic.placeholder='sk-ant-…';etat.textContent='Clé effacée.';};
 env.onclick=demander;
 tq.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))demander();});
 nouv.onclick=()=>{A.messages=[];fil.replaceChildren();etat.textContent='Nouvelle conversation.';};
}

function refuser(){
 const ancre=$a('zone');const sec=n('section',null,'panneau');
 sec.append(n('p','L’agent est réservé au propriétaire du dépôt.'));
 ancre.parentNode.insertBefore(sec,ancre.nextSibling);
}

(async function(){
 try{
  const r=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+cleActuelle(),Accept:'application/vnd.github+json'},cache:'no-store'});
  if(!r.ok){refuser();return;}
  const u=await r.json();
  if(u.id===PROPRIETAIRE)installer();else refuser();
 }catch(e){refuser();}
})();
})();

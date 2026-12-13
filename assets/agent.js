'use strict';
/* SUIVI-ECO - l'agent Eco, page agent.html (entree Agent et simulation). L'IA (API Claude
   d'Anthropic) recoit le CATALOGUE du depot et la liste des fichiers de la
   page ouverte, choisit les fichiers utiles et les fait lire par la page avec
   la cle GitHub deja saisie. Reserve au proprietaire : le bouton n'apparait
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
 "4. Un rapport ou une évolution que tu calcules est marqué « calculé », avec ses deux termes.\n"+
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
    pas.append(n('p',(c.name==='lire_fichier'?'Lit ':c.name==='lire_document'?'Lit ':'Liste ')+(i.chemin||i.dossier||'')+(i.filtres?' · '+JSON.stringify(i.filtres):'')));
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
 const tete=n('div',null,'pan-tete');const td=n('div');td.append(n('h2','Poser une question'),n('p','L’agent lit le catalogue du dépôt, ouvre les fichiers utiles et répond en citant chaque chiffre avec son fichier, sa source et sa période. Ce qu’il n’a pas lu au dépôt, il le dit.'));tete.append(td);
 const reg=n('details',null,'agReglages');reg.id='agReglages';reg.append(n('summary','Réglages : clé d’API Claude et modèle'));
 const lc=n('label','Clé d’API Claude');const ic=n('input');ic.type='password';ic.autocomplete='new-password';ic.name='cle-api-anthropic';ic.setAttribute('data-lpignore','true');ic.spellcheck=false;ic.placeholder=cleClaude()?'Clé en mémoire':'sk-ant-…';lc.append(ic);
 const enr=n('button','Enregistrer la clé','btnPlein');enr.type='button';enr.className='btnPlein agEnr';
 const lg=n('label',null,'case');const cg=n('input');cg.type='checkbox';cg.checked=true;lg.append(cg,document.createTextNode(' Garder la clé dans ce navigateur (à décocher sur un ordinateur partagé)'));
 const ef=n('button','Effacer la clé','lienbtn');ef.type='button';
 const lm=n('label','Modèle');const sm=n('select');sm.id='agModele';for(const [v,l] of MODELES){const o=n('option',l);o.value=v;sm.append(o);}lm.append(sm);
 reg.append(lc,enr,lg,lm,ef,n('p','Les questions et les extraits lus partent chez Anthropic, avec ta clé. Fixe un plafond de dépense mensuel sur console.anthropic.com.','agPetit'));
 const tq=n('textarea');tq.id='agQuestion';tq.rows=3;tq.placeholder='Ex. : qui détient la dette publique française, et comment cela a-t-il évolué depuis 2000 ?';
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

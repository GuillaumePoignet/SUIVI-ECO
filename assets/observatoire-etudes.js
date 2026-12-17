'use strict';

// The data branch is immutable for the duration of a connected session.
let worldIndex, worldRevision, worldLoad, seriesRequest = 0;
let branchLoad, branchData;
let accessConfirmed = false;
let dataRevision = '';
const commonIndicators = {
  'NY.GDP.MKTP.CD':'PIB en dollars courants', 'NY.GDP.MKTP.KD.ZG':'Croissance du PIB réel',
  'NY.GDP.PCAP.CD':'PIB par habitant en dollars courants', 'FP.CPI.TOTL.ZG':'Inflation des prix à la consommation',
  'SP.POP.TOTL':'Population totale', 'SL.UEM.TOTL.ZS':'Chômage (estimation modélisée de l’OIT)',
  'BN.CAB.XOKA.GD.ZS':'Solde courant en % du PIB', 'NE.RSB.GNFS.ZS':'Solde des biens et services en % du PIB',
  'NE.EXP.GNFS.ZS':'Exportations en % du PIB', 'NE.IMP.GNFS.ZS':'Importations en % du PIB',
  'NE.GDI.FTOT.ZS':'Formation brute de capital fixe en % du PIB'
};
function resetPanels(){
  accessConfirmed=false;
  dataRevision='';
  worldIndex=worldRevision=worldLoad=branchLoad=branchData=null;
  seriesRequest++;
  for(const id of ['wdiCode','wdiA','wdiB','wdiStart','wdiEnd','branchYear']) $(id).replaceChildren();
  $('wdiQuery').value='';
  for(const [prefix,msg] of [['wdi','Connecter le dépôt pour comparer les économies.'],['branch','Connecter le dépôt pour consulter les branches.']]){
    $(prefix+'Controls').hidden=true;
    $(prefix+'Result').replaceChildren();
    $(prefix+'Status').textContent=msg;
  }
}
function activatePanel(){
  if(!accessConfirmed)return;
  if(!$('international').hidden) loadWorld();
  if(!$('anatomie').hidden) loadBranches();
}
function geoLabel(code){
  const g=worldIndex.geo[code];
  if(g.type==='economy' && /^[A-Z]{2}$/.test(g.iso2)){
    try{return new Intl.DisplayNames(['fr'],{type:'region',fallback:'none'}).of(g.iso2)||g.name;}catch{}
  }
  return g.name;
}
function fillIndicators(){
  const q=norm($('wdiQuery').value.trim()), select=$('wdiCode'), old=select.value;
  select.replaceChildren();
  for(const i of worldIndex.indicators){
    const fr=commonIndicators[i.code]||'';
    const names=norm([fr,i.name,i.code,i.topic].join(' '));
    if(!q || q.split(/\s+/).every(word=>names.includes(word))) option(select,i.code,fr||i.name);
  }
  const choices=Array.from(select.options,o=>o.value);
  if(choices.includes(old))select.value=old;
  else if(choices.includes('NY.GDP.MKTP.CD'))select.value='NY.GDP.MKTP.CD';
}
async function loadWorld(){
  if(worldIndex||worldLoad)return;
  const g=generation;
  $('wdiStatus').textContent='Ouverture du catalogue Banque mondiale…';
  worldLoad=(async()=>{
    try{
      const ref=await gh('git/ref/heads/eco-wdi');
      if(g!==generation)return;
      const sha=ref.object.sha;
      const index=JSON.parse(await gh('contents/index.json?ref='+encodeURIComponent(sha),true));
      if(g!==generation)return;
      if(index.schema!==1||!index.indicators.length||!index.years.length)throw Error('Catalogue WDI incompatible');
      worldRevision=sha;worldIndex=index;
      const codes=Object.keys(index.geo).sort((a,b)=>geoLabel(a).localeCompare(geoLabel(b),'fr'));
      for(const id of ['wdiA','wdiB']){
        const select=$(id);
        select.replaceChildren();
        if(id==='wdiB')option(select,'','Aucune comparaison');
        for(const [key,title] of [['economy','Pays et territoires'],['aggregate','Agrégats'],['unclassified','Autres géographies']]){
          const group=E('optgroup');group.label=title;
          for(const code of codes.filter(c=>index.geo[c].type===key)) option(group,code,geoLabel(code)+' ('+code+')');
          if(group.children.length)select.append(group);
        }
      }
      $('wdiA').value=index.geo.FRA?'FRA':codes[0];$('wdiB').value=index.geo.DEU?'DEU':'';
      for(const id of ['wdiStart','wdiEnd'])for(const y of index.years)option($(id),y);
      $('wdiStart').value=index.years.includes('2000')?'2000':index.years[0];$('wdiEnd').value=index.years.at(-1);
      fillIndicators();
      $('wdiStatus').textContent=nf.format(index.indicators.length)+' indicateurs · '+nf.format(index.observations)+' observations · collecte du '+index.collected.slice(0,10);
      $('wdiControls').hidden=false;
      await drawWorld();
    }catch(e){if(g===generation){worldIndex=null;worldLoad=null;$('wdiStatus').textContent='Catalogue indisponible : '+e.message+'. Rouvrir cet onglet pour réessayer.';}}
  })();
}
let cachedWorldSeries;
async function drawWorld(){
  const ticket=++seriesRequest, g=generation, code=$('wdiCode').value, box=$('wdiResult');
  box.replaceChildren();
  if(!worldIndex||!code){box.append(E('p','Aucun indicateur correspondant.'));return;}
  const start=$('wdiStart').value,end=$('wdiEnd').value;
  if(start>end){box.append(E('p','La fin de période doit suivre le début.'));return;}
  const selection=[...new Set([$('wdiA').value,$('wdiB').value].filter(Boolean))];
  const info=worldIndex.indicators.find(i=>i.code===code), years=worldIndex.years;
  try{
    if(!cachedWorldSeries||cachedWorldSeries.code!==code){
      cachedWorldSeries={code,promise:gh('contents/series/'+encodeURIComponent(code)+'.json?ref='+worldRevision,true).then(JSON.parse)};
    }
    const values=await cachedWorldSeries.promise;
    if(g!==generation||ticket!==seriesRequest)return;
    const cols=['Année',...selection.map(c=>geoLabel(c)+' ('+c+')')];
    const rows=[];
    years.forEach((y,j)=>{
      if(y<start||y>end)return;
      const row={'Année':y};
      selection.forEach((c,i)=>row[cols[i+1]]=values[c]?.[j]??'');
      rows.push(row);
    });
    box.append(E('h3',commonIndicators[code]||info.name),E('p',info.name+' · '+code+(info.unit?' · '+info.unit:' · Unité non renseignée séparément par le producteur')));
    const specs=selection.map((c,i)=>({label:cols[i+1],points:rows.map(r=>({year:+r['Année'],v:r[cols[i+1]]===''?null:Number(r[cols[i+1]])}))}));
    box.append(worldChart(specs,+start,+end));
    const exportButton=E('button','Exporter la comparaison CSV');
    exportButton.onclick=()=>{
      const exportRows=rows.map(r=>({...r,...Object.fromEntries(cols.slice(1).map(k=>[k,r[k].replace('.',',')])),
        Indicateur:code,Libellé:info.name,Unité:info.unit||'',Source:'https://data.worldbank.org/indicator/'+code,Collecte:worldIndex.collected,Version:worldRevision}));
      saveCSV(exportRows,[...cols,'Indicateur','Libellé','Unité','Source','Collecte','Version'],'WDI_'+code+'.csv');
    };
    const display=rows.map(r=>Object.fromEntries(cols.map((c,i)=>[c,i===0?r[c]:r[c]===''?'—':r[c].replace('.',',')])));
    box.append(link('Fiche du producteur','https://data.worldbank.org/indicator/'+encodeURIComponent(code)),E('p','Une cellule vide à l’export indique une observation absente.'),exportButton, dataTable(display.reverse(),cols));
  }catch(e){if(g===generation&&ticket===seriesRequest){cachedWorldSeries=null;box.replaceChildren(E('p','Lecture impossible : '+e.message,'error'));}}
}
function worldChart(specs,start,end){
  const box=E('figure'), all=specs.flatMap(s=>s.points.map(p=>p.v)).filter(v=>v!==null);
  if(!all.length)return E('p','Aucune observation pour la période et les géographies choisies.');
  const colors=['#245683','#ae4d19'],lo=Math.min(...all),hi=Math.max(...all);
  const x=y=>64+(end===start?0.5:(y-start)/(end-start))*484;
  const y=v=>hi===lo?95:170-(v-lo)/(hi-lo)*145;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 580 208');svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Comparaison sur une même échelle, de '+start+' à '+end+'. Valeurs détaillées dans le tableau.');
  function mark(tag,attrs,label){
    const n=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(label!=null)n.textContent=label;
    svg.append(n);
  }
  for(const tick of new Set([lo,hi])){
    mark('line',{x1:64,x2:548,y1:y(tick),y2:y(tick),stroke:'#d3dce2'});
    mark('text',{x:58,y:y(tick)+4,'text-anchor':'end','font-size':11},new Intl.NumberFormat('fr',{notation:'compact',maximumFractionDigits:2}).format(tick));
  }
  for(const year of new Set([start,end]))mark('text',{x:x(year),y:196,'text-anchor':'middle','font-size':12},year);
  specs.forEach((s,i)=>{
    let prev=null;
    for(const p of s.points){
      if(p.v===null){prev=null;continue;}
      if(prev)mark('line',{x1:x(prev.year),y1:y(prev.v),x2:x(p.year),y2:y(p.v),stroke:colors[i],'stroke-width':2,'stroke-dasharray':i?'5 3':'none'});
      mark('circle',{cx:x(p.year),cy:y(p.v),r:2,fill:colors[i]});prev=p;
    }
  });
  box.append(svg,E('figcaption',specs.map((s,i)=>s.label+(i?' · pointillés':' · trait plein')+' · '+s.points.filter(p=>p.v!==null).length+' observations').join(' | ')));
  return box;
}

const sectorFiles=['M2_COMPTES_BRANCHES_A17_1949-2024','M2_EMPLOI_BRANCHES_A17_1949-2025','M2_BRANCHES_A17'];
async function loadBranches(){
  if(branchLoad)return;
  const g=generation;
  $('branchStatus').textContent='Lecture des comptes et des heures travaillées…';
  branchLoad=Promise.all(sectorFiles.map(p=>getData('ECO/series/'+p+'.csv'))).then(([accounts,labor,names])=>{
    if(g!==generation)return;
    const byYear=new Map();
    function collect(data,view,needed){
      for(const row of data.rows){
        if(row.vue!==view||!needed.includes(row.grandeur)||C.numeric(row.valeur)===null)continue;
        if(!byYear.has(row.annee))byYear.set(row.annee,new Map());
        const sectors=byYear.get(row.annee);
        if(!sectors.has(row.code))sectors.set(row.code,{});
        const fields=sectors.get(row.code);
        if(row.grandeur in fields)throw Error('Doublon branche/année');
        const expected={heures_travaillees_total:'millions_heures',emploi_total_etp:'milliers_personnes'}[row.grandeur]||'MEUR';
        if(row.unite!==expected)throw Error('Unité inattendue : '+row.grandeur);
        fields[row.grandeur]=C.numeric(row.valeur);
      }
    }
    collect(accounts,'courant',['valeur_ajoutee','remuneration_salaries','excedent_brut_revenu_mixte']);
    collect(labor,'quantite',['heures_travaillees_total','emploi_total_etp']);
    branchData={byYear,names:names.rows.filter(r=>r.code!=='TOTAL'),meta:[accounts.meta,labor.meta]};
    const years=[...byYear.keys()].filter(y=>byYear.get(y).get('TOTAL')?.valeur_ajoutee!=null).sort().reverse();
    $('branchYear').replaceChildren();
    for(const year of years)option($('branchYear'),year);
    $('branchControls').hidden=false;$('branchStatus').textContent='Comptes nationaux INSEE · nomenclature A17 · montants aux prix courants.';
    drawBranches();
  }).catch(e=>{if(g===generation){branchLoad=null;$('branchStatus').textContent=e.message;}});
}
function drawBranches(){
  if(!branchData)return;
  const year=$('branchYear').value, sectors=branchData.byYear.get(year),total=sectors.get('TOTAL').valeur_ajoutee;
  const share=(a,b)=>a==null||!(b>0)?null:100*a/b;
  const rows=branchData.names.map(n=>{
    const f=sectors.get(n.code)||{};
    return {'Année':year,'Code A17':n.code,'Branche':n.libelle,'VA (M€)':f.valeur_ajoutee,'Part de la VA totale (%)':share(f.valeur_ajoutee,total),
      'Rémunération / VA (%)':share(f.remuneration_salaries,f.valeur_ajoutee),'EBE et revenu mixte / VA (%)':share(f.excedent_brut_revenu_mixte,f.valeur_ajoutee),
      'Emploi (milliers d’ETP)':f.emploi_total_etp,'Heures (millions)':f.heures_travaillees_total};
  }).sort((a,b)=>(b['VA (M€)']??-Infinity)-(a['VA (M€)']??-Infinity));
  const cols=Object.keys(rows[0]), button=E('button','Exporter les branches en CSV');
  button.onclick=()=>{
    const refs=sectorFiles.slice(0,2).map(p=>'ECO/series/'+p+'.csv').join(' | ');
    const data=rows.map(row=>({...Object.fromEntries(cols.map(k=>[k,typeof row[k]==='number'?String(row[k]).replace('.',','):row[k]])),Producteur:'INSEE',Sources:refs,Version:dataRevision}));
    saveCSV(data,[...cols,'Producteur','Sources','Version'],'ECO_branches_A17_'+year+'.csv');
  };
  const display=rows.map(r=>Object.fromEntries(cols.map(k=>[k,r[k]==null?'—':typeof r[k]==='number'?nf.format(r[k]):r[k]])));
  $('branchResult').replaceChildren(button,dataTable(display,cols),add(E('details'),E('summary','Sources et définitions'),...branchData.meta.map(s=>E('pre',s))));
}

const questionAliases = [
  [/revenus? des menages/, 'revenu disponible'],
  [/prix a la consommation|cout de la vie/, 'inflation'],
  [/deficit public/, 'solde public'],
  [/commerce exterieur/, 'commerce exterieur'],
  [/nombre d.habitants/, 'population']
];
function questionChoices(){
  if(!manifest)return;
  const query=norm($('ecoQuestion').value);
  const interval=query.match(/(?:entre|de)\s+(\d{4})\s+(?:et|a)\s+(\d{4})/);
  const since=query.match(/depuis\s+(\d{4})/), until=query.match(/jusqu['’]?a\s+(\d{4})/), single=query.match(/\ben\s+(\d{4})/);
  $('questionStart').value=interval?.[1]||since?.[1]||single?.[1]||'';
  $('questionEnd').value=interval?.[2]||until?.[1]||single?.[1]||'';
  const unavailable=[
    [/pouvoir d.achat/, 'Le pouvoir d’achat exige un revenu corrigé des prix. Cette fiche reste à construire.'],
    [/retraites?|pensions? de retraite/, 'La fiche sur les pensions de retraite reste à construire.'],
    [/deficit de l.etat|solde de l.etat/, 'La fiche dédiée à l’État seul reste à construire. Le solde public couvre toutes les administrations.'],
    [/balance commerciale/, 'Préciser le champ souhaité. La rubrique Commerce propose les marchandises. Les fiches de solde extérieur portent sur les biens et services.'],
    [/nombre d.entreprises|combien d.entreprises/, 'Pour le stock d’entreprises, consulter les fichiers Esane dans l’explorateur. La fiche de créations mesure un flux.']
  ].find(([pattern])=>pattern.test(query));
  if(unavailable){
    $('questionSeries').replaceChildren();$('questionFeedback').textContent=unavailable[1];resetNoteOutput();return;
  }
  const expanded=[query,...questionAliases.filter(([pattern])=>pattern.test(query)).map(x=>x[1])].join(' ');
  const ignore=new Set(['que','quel','quelle','quels','quelles','comment','est','les','des','par','une','pour','dans','qui','sur','france','francais','depuis','evolue','evolution','entre','avec','quoi']);
  const terms=[...new Set(expanded.split(/[^a-z0-9]+/).filter(t=>t.length>2 && !ignore.has(t) && !/^\d+$/.test(t)))];
  const specs=[...manifest.indicators,...manifest.derived];
  const ranked=specs.map(i=>{
    const label=norm(i.label),domain=norm(i.domain);
    const score=terms.reduce((s,t)=>s+(label.includes(t)?3:domain.includes(t)?1:0),0);
    return {i,score};
  }).filter(x=>!terms.length||x.score>0).sort((a,b)=>b.score-a.score);
  const select=$('questionSeries');select.replaceChildren();
  for(const {i} of ranked)option(select,i.label);
  $('questionFeedback').textContent=ranked.length?ranked.length+' série(s) proposée(s). Vérifier la série et la période ci-dessous.':'Aucune série correspondante. Essayer un thème ou un mot du libellé.';
  resetNoteOutput();
}
function resetNoteOutput(){ $('questionNote').replaceChildren(); }
function buildNote(){
  resetNoteOutput();
  const box=$('questionNote'), selected=$('questionSeries').value;
  if(!accessConfirmed){box.append(E('p','Connecter le dépôt pour calculer la note.'));return;}
  if(!selected){box.append(E('p','Choisir une série disponible.'));return;}
  const spec=[...manifest.indicators,...manifest.derived].find(i=>i.label===selected);
  const sources=spec.inputs?spec.inputs.map(key=>manifest.indicators.find(i=>i.label===key)):[spec];
  try{
    const inputs=sources.map(i=>results.get(i.label));
    if(inputs.some(r=>!r?.points))throw Error('Série source encore en lecture ou indisponible.');
    const data=spec.inputs?C.deriveAnnual(spec,inputs):inputs[0];
    const start=$('questionStart').value.trim(),end=$('questionEnd').value.trim();
    if([start,end].some(v=>v && !/^\d{4}$/.test(v)) || (start&&end&&start>end))throw Error('Indiquer une période valide, en années.');
    const points=data.points.filter(p=>(!start||p.t.slice(0,4)>=start)&&(!end||p.t.slice(0,4)<=end));
    if(!points.length)throw Error('Aucune observation pour la période choisie.');
    const first=points[0],last=points.at(-1),delta=last.v-first.v;
    box.append(E('h3',spec.label));
    let note='En '+last.t+', la série atteint '+format(last.v,data.unit)+'.';
    if(points.length>1){
      const diff=data.unit==='pct'?nf.format(Math.abs(delta))+' point(s) de pourcentage':format(Math.abs(delta),data.unit);
      note+=' En '+first.t+', elle s’établissait à '+format(first.v,data.unit)+'. ';
      note+=delta===0?'Les deux observations sont égales.':'L’écart entre les deux observations est '+(delta>0?'une hausse de ':'une baisse de ')+diff+'.';
    }
    box.append(E('p',note),spark(points,true),E('p',points.length+' observations · '+spec.freq+(spec.formula?' · '+spec.formula:'')));
    for(let i=0;i<sources.length;i++){
      const s=sources[i];
      box.append(add(E('details'),E('summary','Source · '+s.label),link(s.path,'https://github.com/GuillaumePoignet/DEPOT-AGENT-ECO/blob/'+dataRevision+'/'+s.path),E('pre',inputs[i].meta)));
    }
    const button=E('button','Exporter les observations CSV');
    button.onclick=()=>{
      const rows=points.map(p=>({Période:p.t,Indicateur:spec.label,Valeur:String(p.v).replace('.',','),Unité:data.unit,Sources:sources.map(s=>s.path).join(' | '),Version:dataRevision}));
      saveCSV(rows,Object.keys(rows[0]),'ECO_note.csv');
    };box.append(button);
  }catch(e){box.append(E('p',e.message,'warn'));}
}

'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number.isFinite(v)?v:0);
const num=(v,d=0)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:d}).format(Number.isFinite(v)?v:0);
const ratio=v=>v===null?'—':num(v,2)+'×';
const round=v=>Math.round(v*100)/100;
const STORAGE='basepath-underwriting-v1';
let state=UW.demo(), tab='overview', result, saveTimer, toastTimer;
try{const stored=localStorage.getItem(STORAGE);if(stored)state=validate(JSON.parse(stored));}catch(err){console.warn('Could not load model',err)}
const tabs=[['overview','Overview'],['rent','Rent roll'],['capital','Replacement costs'],['expenses','Operating expenses'],['budget','Development budget'],['finance','Financing'],['mortgage','Mortgage schedule'],['cash','Cash flow']];
function validate(x){
  if(!x||x.version!==1||!Array.isArray(x.buildings)||!Array.isArray(x.components)||!x.assumptions||!x.finance||!x.rents||!x.expenses)throw Error('Not a valid Basepath underwriting model (version 1).');
  const d=UW.demo(), cleanNum=(val,def=0)=>typeof val==='number'&&Number.isFinite(val)?Math.max(0,val):def;
  const pick=(obj,def)=>Object.fromEntries(Object.keys(def).map(k=>[k,typeof def[k]==='number'?cleanNum(obj[k],def[k]):typeof def[k]==='boolean'?(typeof obj[k]==='boolean'?obj[k]:def[k]):typeof obj[k]==='string'?obj[k]:def[k]]));
  const bIds=new Set();
  const builds=x.buildings.map((b,i)=>{
    if(!b||!Array.isArray(b.rows))throw Error('A building is missing rent roll rows.');
    const def=UW.newBuilding(i+1), next=pick(b,def);
    next.id=typeof b.id==='string'&&b.id&&!bIds.has(b.id)?b.id:UW.uid();bIds.add(next.id);
    next.name=String(b.name??def.name).slice(0,150);
    next.heat=['coned','national','electric','oil','resident','none'].includes(b.heat)?b.heat:def.heat;
    next.hotWater=['coned','national','electric','resident','none'].includes(b.hotWater)?b.hotWater:def.hotWater;
    next.electric=b.electric==='elevator'?'elevator':'walkup';
    next.rows=b.rows.map(r=>({id:UW.uid(),label:String(r.label??'').slice(0,150),bedrooms:UW.int(r.bedrooms),count:UW.int(r.count),rent:r.rent===null||r.rent===''||r.rent===undefined?null:cleanNum(r.rent)}));
    return next;
  });
  const rents=Object.fromEntries(Object.entries(x.rents).filter(([k])=>/^\d+$/.test(k)).map(([k,v])=>[k,cleanNum(v)]));
  const assumptions=pick(x.assumptions,d.assumptions),finance=pick(x.finance,d.finance);
  finance.mode=finance.mode==='manual'?'manual':'auto';finance.dscr=Math.max(.01,finance.dscr);
  ['bankAmort','bankTerm','cityTerm'].forEach(k=>finance[k]=Math.max(1,UW.int(finance[k])));
  const budget=UW.budgetDefaults();
  if(x.budget&&typeof x.budget==='object'){
    budget.initialReplacementReserve=cleanNum(x.budget.initialReplacementReserve);
    if(Array.isArray(x.budget.uses))budget.uses=x.budget.uses.filter(l=>l&&typeof l==='object').map(l=>({id:UW.uid(),label:String(l.label??'Development use').slice(0,150),group:l.group==='soft'?'soft':'other',amount:cleanNum(l.amount)}));
    if(Array.isArray(x.budget.sources))budget.sources=x.budget.sources.filter(l=>l&&typeof l==='object').map(l=>({id:UW.uid(),label:String(l.label??'Other source').slice(0,150),amount:cleanNum(l.amount)}));
  }
  const projection=pick(x.projection||{},UW.projectionDefaults());
  ['rentGrowth','otherGrowth','expenseGrowth','reserveGrowth'].forEach(k=>{if(typeof x.projection?.[k]==='number'&&Number.isFinite(x.projection[k]))projection[k]=Math.max(-99,Math.min(100,x.projection[k]));});
  projection.years=Math.min(60,Math.max(1,UW.int(projection.years)));

  return {version:1,budget,projection,project:String(x.project??'Untitled project').slice(0,150),buildings:builds,rents:{...d.rents,...rents},assumptions,finance,
    expenses:Object.fromEntries(UW.M.filter(m=>x.expenses[m.key]&&typeof x.expenses[m.key].override==='number'&&Number.isFinite(x.expenses[m.key].override)).map(m=>[m.key,{override:cleanNum(x.expenses[m.key].override)}])),
    customExpenses:Array.isArray(x.customExpenses)?x.customExpenses.map(c=>({id:UW.uid(),label:String(c.label??'Other expense').slice(0,150),amount:cleanNum(c.amount)})):[],
    components:x.components.map(c=>({id:UW.uid(),buildingId:bIds.has(c.buildingId)?c.buildingId:'all',name:String(c.name??'Component').slice(0,150),qty:cleanNum(c.qty),unitCost:cleanNum(c.unitCost),life:Math.max(1,UW.int(c.life)),age:UW.int(c.age),include:c.include!==false}))};
}
function val(path){return path.split('.').reduce((a,k)=>a?.[k],state)}
function set(path,v){const a=path.split('.');let cur=state;for(const k of a.slice(0,-1)){if(!cur[k]||typeof cur[k]!=='object')cur[k]={};cur=cur[k];}cur[a.at(-1)]=v}
function save(){clearTimeout(saveTimer);try{localStorage.setItem(STORAGE,JSON.stringify(state));$('#saveStatus').textContent='Saved in browser'}catch(e){$('#saveStatus').textContent='Storage unavailable';} }
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3500)}
function dl(name,data,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function fname(){return state.project.trim().replace(/[^\w\-]+/g,'_').slice(0,80)||'Basepath_model'}
function btn(label,action,cls='',data=''){return '<button type="button" class="'+cls+'" data-action="'+action+'" '+data+'>'+label+'</button>'}
function input(path,options={}){const {type='number',min=0,max,step='any',placeholder='',cls='',aria,nullable=false}=options;let value=val(path);return '<input class="'+cls+'" type="'+type+'" data-path="'+esc(path)+'" value="'+esc(value??'')+'" '+(type==='number'?'min="'+min+'" step="'+step+'" '+(max!==undefined?'max="'+max+'"':''):'maxlength="150"')+' '+(nullable?'data-nullable="true"':'')+' placeholder="'+esc(placeholder)+'" aria-label="'+esc(aria??path)+'">'}
function select(path,options,label){return '<select data-path="'+path+'" aria-label="'+esc(label??path)+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(val(path))===String(v)?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>'}
function field(label,path,opts={}){return '<label class="field"><span>'+esc(label)+'</span>' + (opts.options?select(path,opts.options,label):input(path,{...opts,aria:label}))+(opts.hint?'<small>'+esc(opts.hint)+'</small>':'')+'</label>'}
function check(path,label){return '<label><input type="checkbox" data-path="'+path+'" '+(val(path)?'checked':'')+'>'+esc(label)+'</label>'}
function out(key,klass=''){return '<span class="'+klass+'" data-out="'+esc(key)+'"></span>'}
function stat(label,key,cls=''){return '<div class="stat-row '+cls+'"><span>'+esc(label)+'</span><strong data-out="'+key+'"></strong></div>'}
function head(title,desc,actions=''){return '<div class="section-head"><div><h2>'+title+'</h2><p>'+desc+'</p></div><div class="actions">'+actions+'</div></div>'}
function card(title,content,subtitle='',actions=''){return '<section class="card"><div class="card-head"><div><h3>'+title+'</h3>'+(subtitle?'<p>'+subtitle+'</p>':'')+'</div>'+actions+'</div>'+content+'</section>'}
function table(headers,body,foot=''){return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th'+(h.startsWith('~')?' class="num"':'')+'>'+esc(h.replace(/^~/,''))+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody>'+(foot?'<tfoot>'+foot+'</tfoot>':'')+'</table></div>'}
function mini(label,key){return '<div><span>'+label+'</span><strong data-out="'+key+'"></strong></div>'}
function summaryStats(){return '<div class="mini-stats">'+mini('Annual potential rent','gross')+mini('Effective gross income','egi')+mini('Underwritten NOI','noi')+'</div>'}
function overview(){
 const buildingRows=state.buildings.map((b,i)=>'<tr><td>'+esc(b.name)+'</td><td class="num">'+out('b'+i+'units')+'</td><td class="num">'+out('b'+i+'rooms')+'</td><td class="num">'+out('b'+i+'monthly')+'</td><td class="num">'+out('b'+i+'annual')+'</td></tr>').join('');
 return head('Project overview','A live summary of income, capital needs and debt capacity.',btn('Export summary CSV','summarycsv','small')+btn('Print summary','print','small'))+
 '<div id="overviewWarning"></div><div class="grid2">'+card('Year 1 stabilized operations',stat('Potential residential rent','gross')+stat('Vacancy / collection loss','vacancy','sub')+stat('Other annual income','other','sub')+stat('Effective gross income','egi','total')+stat('Operating expenses','opex')+stat('NOI before replacement reserve','beforeReserve')+stat('Annual replacement reserve','reserve','sub')+stat('Underwritten NOI','noi','total')+stat('Total annual debt service','ds')+stat('Cash flow after debt service','cashflow','total'),'Annual figures · reserve treatment configurable')+
 card('Capital stack','<div class="mini-stats">'+mini('Total development uses','uses')+mini('Funding gap','gap')+'</div><div id="capitalStack"></div>'+stat('New bank loan','bank')+stat('New City Capital','city')+stat('Other non-debt sources','nonDebt')+stat('Unfunded amount / (surplus)','gap','total')+stat('Actual DSCR','actualDSCR')+stat('City Capital per unit','cityPerUnit')+btn('Open financing →','goto','primary','data-target="finance"'),'Based on the current underwriting assumptions')+'</div>'+
 '<div class="gridEqual">'+card('Development budget', '<div class="mini-stats">'+mini('Total uses','uses')+mini('Total sources','totalSources')+mini('Unfunded / (surplus)','gap')+'</div>'+btn('Open development budget →','goto','small','data-target="budget"'),'Detailed closing sources and uses')+card('Long-term feasibility','<div class="mini-stats">'+mini('Year 15 DSCR','year15DSCR')+mini('First negative operating year','firstNegOperating')+mini('First negative net year','firstNegNet')+'</div>'+ '<div id="projectionOverview"></div>'+btn('Open cash flow →','goto','small','data-target="cash"'),'Cash flow after reserve deposits, replacement shortfalls and maturities')+'</div>'+
 card('Building portfolio',table(['Building','~Units','~Rooms','~Monthly rent','~Annual rent'],buildingRows||'<tr><td colspan="5" class="empty">No buildings yet.</td></tr>','<tr><td>Total</td><td class="num">'+out('units')+'</td><td class="num">'+out('rooms')+'</td><td class="num">'+out('monthly')+'</td><td class="num">'+out('gross')+'</td></tr>'),'',btn('Edit rent roll →','goto','small','data-target="rent"'))+
 '<div class="gridEqual">'+card('Near-term rehabilitation',stat('Hard costs in current scope','hard')+stat('Hard cost contingency','hardCont')+stat('Annualized replacement need','annualized')+stat('Future forecast (nominal)','future')+btn('Edit replacement costs →','goto','small','data-target="capital"'))+card('Model assumptions','<div class="fields two">'+field('Residential vacancy / collections (%)','assumptions.vacancy',{max:100,step:.1})+field('Other annual income ($)','assumptions.otherIncome')+field('Target DSCR (×)','finance.dscr',{min:.01,step:.01})+field('Bank interest rate (%)','finance.bankRate',{max:100,step:.01})+'</div><div class="callout">All tabs use the same assumptions. Adjust any rate or scope and the portfolio recalculates instantly.</div>')+'</div>';
}
function rent(){
 const keys=[...new Set([...Object.keys(state.rents).map(Number),...state.buildings.flatMap(b=>b.rows.map(r=>UW.int(r.bedrooms)))])].sort((a,b)=>a-b);
 const templateFields=keys.map(k=>field(k===0?'Studio · $/month':k+' BR · $/month','rents.'+k,{step:1})).join('');
 const heat=[['coned','Gas · Con Edison'],['national','Gas · National Grid'],['electric','Electric heat'],['oil','Oil · heat + DHW'],['resident','Resident pays · common only'],['none','No owner heating']];
 const dhw=[['coned','Gas · Con Edison'],['national','Gas · National Grid'],['electric','Electric DHW'],['resident','Resident pays'],['none','Not applicable']];
 let cards=state.buildings.map((b,i)=>{
  const p='buildings.'+i;
  const rows=b.rows.map((r,j)=>{
    const q=p+'.rows.'+j;
    return '<tr><td>'+input(q+'.label',{type:'text',placeholder:'Optional unit / type',cls:'text-input',aria:'Unit or type'})+'</td><td>'+input(q+'.count',{step:1,aria:'Number of identical units'})+'</td><td>'+input(q+'.bedrooms',{step:1,aria:'Bedrooms per unit'})+'</td><td class="num">'+out('r'+i+'_'+j+'default')+'</td><td>'+input(q+'.rent',{nullable:true,step:1,placeholder:'Use default',cls:'rent-override',aria:'Monthly rent override'})+'</td><td class="num">'+out('r'+i+'_'+j+'rent')+'</td><td class="num"><strong>'+out('r'+i+'_'+j+'monthly')+'</strong></td><td>'+btn('×','removerow','danger','data-b="'+i+'" data-r="'+j+'" aria-label="Remove rent row"')+'</td></tr>';
  }).join('');
  return '<section class="card"><div class="card-head"><div class="building-name">'+input(p+'.name',{type:'text',aria:'Building name'})+'</div><div class="building-summary"><span><strong>'+out('b'+i+'units')+'</strong> units</span><span><strong>'+out('b'+i+'monthly')+'</strong> / mo</span>'+btn('Remove building','removebuilding','small','data-b="'+i+'"')+'</div></div><div class="building-options">'+field('Owner heating fuel',p+'.heat',{options:heat})+field('Owner hot water',p+'.hotWater',{options:dhw})+field('Common electricity',p+'.electric',{options:[['walkup','Walk-up'],['elevator','Elevator building']]})+field('Elevator cabs',p+'.elevators',{step:1})+'</div><div class="check-row">'+check(p+'.union','Union / prevailing wage')+check(p+'.audited','Audited accounting')+check(p+'.cooling','Owner-paid apartment cooling (not PB S8)')+'</div>'+
 table(['Unit / group','~Units','~BR / unit','~Default rent','~Override / mo','~Applied rent','~Monthly total',''],rows||'<tr><td colspan="8" class="empty">Add a unit or group to this building.</td></tr>','<tr><td>Total</td><td class="num">'+out('b'+i+'units')+'</td><td></td><td colspan="3"></td><td class="num">'+out('b'+i+'monthly')+'</td><td></td></tr>')+
 '<div class="actions" style="margin-top:12px">'+btn('+ Add rent row','addrow','small primary','data-b="'+i+'"')+btn('+ Add individual unit','addunit','small','data-b="'+i+'"')+'</div></section>';
 }).join('');
 return head('Rent roll','Group identical units by bedroom count, or enter one row per apartment. Add as many buildings as needed.',btn('Export rent roll CSV','rentcsv','small')+btn('+ Add building','addbuilding','primary'))+
 card('Bedroom rent defaults','<div class="fields" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">'+templateFields+'</div><div class="actions" style="margin-top:12px">'+btn('+ Add bedroom type','addtype','small')+'</div>','Blank rent overrides inherit these monthly amounts.')+
 card('Revenue assumptions','<div class="fields two">'+field('Residential vacancy / collections (%)','assumptions.vacancy',{max:100,step:.1,hint:'CPC: 10% for preservation without excellent collections; adjust with evidence.'})+field('Other annual income ($)','assumptions.otherIncome',{hint:'Net collected non-residential and miscellaneous income.'})+'</div><div style="margin-top:14px">'+summaryStats()+'</div>')+
 (cards||'<div class="card empty">No buildings. Add one to begin.</div>')+card('Portfolio totals','<div class="mini-stats">'+mini('Number of buildings','buildingCount')+mini('Total units','units')+mini('Total underwriting rooms','rooms')+mini('Average monthly rent','avgrent')+'</div>','CPC rooms = bedrooms + 2 per apartment.');
}
function capital(){
 const options=[['all','Project-wide'],...state.buildings.map(b=>[b.id,b.name])];
 const rows=state.components.map((c,i)=>{const p='components.'+i;return '<tr><td>'+select(p+'.buildingId',options,'Component building')+'</td><td>'+input(p+'.name',{type:'text',cls:'text-input',aria:'Component'})+'</td><td>'+input(p+'.qty',{aria:'Quantity'})+'</td><td>'+input(p+'.unitCost',{aria:'Replacement cost each'})+'</td><td>'+input(p+'.life',{min:1,step:1,aria:'Useful life years'})+'</td><td>'+input(p+'.age',{step:1,aria:'Current age years'})+'</td><td class="num">'+out('c'+i+'remain')+'</td><td style="text-align:center"><input type="checkbox" data-path="'+p+'.include" '+(c.include?'checked':'')+' aria-label="Include component"></td><td class="num">'+out('c'+i+'cost')+'</td><td>'+out('c'+i+'scope')+'</td><td>'+btn('×','removecap','danger','data-i="'+i+'" aria-label="Remove component"')+'</td></tr>'}).join('');
 return head('Replacement cost schedule','Estimate rehabilitation hard costs from component quantities, useful life, age and replacement costs.',btn('Export schedule CSV','capcsv','small')+btn('+ Add component','addcap','primary'))+
 card('Scope assumptions','<div class="fields">'+field('Rehab scope: due within (years)','assumptions.rehabWindow',{step:1,hint:'Included components due within this window are priced at today’s cost and funded now.'})+field('Forecast horizon (years)','assumptions.forecastYears',{min:1,max:60,step:1})+field('Annual cost escalation (%)','assumptions.capInflation',{max:100,step:.1})+'</div><div class="mini-stats" style="margin-top:14px">'+mini('Current hard costs','hard')+mini('Annualized replacement need','annualized')+mini('Future replacement forecast','future')+'</div>')+
 card('Capital needs by component',table(['Building','Component','~Qty','~Cost / item','~Life (yr)','~Age (yr)','~Due in (yr)','Include','~Total cost','Treatment',''],rows||'<tr><td colspan="11" class="empty">Add components to estimate capital needs.</td></tr>','<tr><td colspan="8">Hard costs funded at closing</td><td class="num">'+out('hard')+'</td><td colspan="2"></td></tr>'),'Uncheck Include to exclude a component from both rehab and future forecast. A future component remains in the forecast.')+
 card('Replacement forecast','<div id="forecastChart"></div><div class="legend"><span><i style="background:#245451"></i>Closing scope</span><span><i style="background:#74a7a1"></i>Future nominal cost</span></div><div id="forecastTable"></div><div class="callout">Annualized replacement need is a planning metric (cost ÷ useful life), not an extra operating expense. The actual annual replacement reserve is set in Operating expenses.</div>');
}
function expenses(){
 const e=result.e;
 const rows=e.lines.map((l,i)=>{
 if(l.custom){const j=state.customExpenses.findIndex(x=>x.id===l.key),p='customExpenses.'+j;return '<tr><td>'+input(p+'.label',{type:'text',cls:'text-input',aria:'Custom expense label'})+'</td><td>$/year</td><td class="num">1</td><td class="num">—</td><td>'+input(p+'.amount',{aria:'Annual expense'})+'</td><td><input type="range" data-path="'+p+'.amount" min="0" max="'+Math.max(100000,l.rate*2)+'" step="100" value="'+l.rate+'" aria-label="Adjust custom expense"></td><td class="num"><strong>'+out('exp'+l.key)+'</strong></td><td>'+btn('×','removecustom','danger','data-i="'+j+'" aria-label="Remove custom expense"')+'</td></tr>'}
 const path='expenses.'+l.key+'.override', max=Math.max(l.basis==='%'?20:0,l.key==='management'?20:0,l.key==='tax'||l.key==='other'?100000:0,Math.ceil(l.standard*2),Math.ceil(l.rate*2),500*(l.key!=='management'));
 return '<tr><td><strong>'+esc(l.label)+'</strong>'+(l.detail?'<div class="subtle" style="white-space:normal;max-width:260px">'+esc(l.detail)+'</div>':'')+'</td><td>'+esc(l.basis)+'</td><td class="num">'+out('basis'+l.key)+'</td><td class="num">'+out('std'+l.key)+'</td><td><input type="number" data-path="'+path+'" data-rate-key="'+l.key+'" data-nullable="true" min="0" step="any" value="'+round(l.rate)+'" aria-label="'+esc(l.label)+' rate"></td><td class="slidercell"><input type="range" data-path="'+path+'" data-rate-key="'+l.key+'" min="0" max="'+max+'" step="'+(l.key==='management'?0.1:1)+'" value="'+l.rate+'" aria-label="Adjust '+esc(l.label)+' rate"></td><td class="num"><strong>'+out('exp'+l.key)+'</strong></td><td>'+btn('Reset','resetexpense','small reset-rate','data-key="'+l.key+'"')+'</td></tr>';
 }).join('');
 return head('Operating expenses','2026 CPC preservation standards, calculated from your rent roll and building assumptions.',btn('Export M&O CSV','expcsv','small')+btn('Reset all to CPC','resetexpenses','small')+btn('+ Custom expense','addexpense','primary'))+
 '<div class="gridEqual">'+card('Underwriting assumptions','<div class="fields two">'+field('Management standard','assumptions.managementType',{options:[['standard','Standard · 6.5% EGI'],['special','Co-op / LIHTC / supportive · 8% EGI']]})+field('Vacancy / collections (%)','assumptions.vacancy',{max:100,step:.1})+'</div><div class="check-row">'+check('assumptions.managementReserve','Deduct replacement reserve before debt sizing')+'</div><p class="subtle">Fuel, common electric, payroll, audits and owner-paid cooling are set per building in the Rent roll. Exactly 20 units uses the small-building schedule as a model assumption.</p>')+
 card('Year 1 operating summary','<div class="mini-stats">'+mini('Operating costs (excl. reserve)','opex')+mini('Replacement reserve','reserve')+mini('Underwritten NOI','noi')+'</div>'+stat('Operating expense per unit','opexunit')+stat('Income / operating expense','ie'),'All annual amounts')+'</div>'+
 card('CPC-derived budget',table(['Expense category','Rate basis','~Quantity / basis','~CPC rate','~Applied rate','Adjust rate','~Annual cost',''],rows,'<tr><td colspan="6">Operating expenses + reserve</td><td class="num">'+out('allCosts')+'</td><td></td></tr>'),'Set a rate directly or use the slider. Reset returns that line to its calculated benchmark.')+
 '<div class="callout">Standard rates are weighted across buildings where necessary. Taxes and custom costs are project-specific. The 2026 CPC schedule omits an explicit exactly-20-unit rate; this model uses the small-property rates. Verify actual insurance, taxes, contract costs and utility responsibility.</div><div class="source-links"><a href="https://www.nyc.gov/assets/hpd/downloads/pdfs/services/cpc-maintenance-operations-standards.pdf" target="_blank" rel="noopener">2026 CPC standards (PDF)</a><a href="https://www.nyc.gov/site/hpd/services-and-information/underwriting-electric-high-performance-buildings.page" target="_blank" rel="noopener">HPD guidance</a></div>';
}
function finance(){
 const mode=state.finance.mode;
 const toggle='<div class="mode-toggle">'+btn('Auto-size','automode',mode==='auto'?'active':'')+btn('Manual amounts','manualmode',mode==='manual'?'active':'')+'</div>';
 return head('Permanent financing','Underwrite senior bank debt and gap-financing City Capital against combined debt service.',btn('Export sources & uses CSV','financecsv','small')+btn('Print financing','print','small'))+
 '<div id="financeWarning"></div><div class="grid2">'+card('Development uses',stat('Selected rehab hard costs','hard')+stat('Hard cost contingency','hardCont')+stat('Itemized soft costs','budgetSoft')+stat('Soft cost contingency','softCont')+stat('Other development uses','budgetOther')+stat('Total uses','uses','total')+btn('Open development budget →','goto','small','data-target="budget"'),'Linked to development budget')+
 card('Sources and retained debt','<div class="fields two">'+field('Annual debt service on retained debt ($)','finance.existingDS',{hint:'Do not include loans fully paid off at closing.'})+'</div>'+stat('Total non-debt / other sources','nonDebt')+stat('Net financing requirement','need','total')+stat('Total modeled sources','totalSources')+btn('Open development budget →','goto','small','data-target="budget"'),'All closing sources flow from the development budget')+'</div>'+
 '<div class="gridEqual">'+card('Bank debt terms','<div class="fields two">'+field('Target combined DSCR (×)','finance.dscr',{min:.01,step:.01})+field('Bank interest (%)','finance.bankRate',{max:100,step:.01})+field('Amortization (years)','finance.bankAmort',{min:1,step:1})+field('Loan maturity (years)','finance.bankTerm',{min:1,step:1})+field('Maximum bank loan ($)','finance.bankLimit',{hint:'0 = no additional cap. Enter appraisal/LTV or lender limit if applicable.'})+'</div>'+stat('Annual mortgage constant','constant')+stat('Available new annual debt service','capacity')+stat('Bank-only loan capacity','standalone','total')+stat('Bank balance at maturity','bankBalloon'),'Fixed-rate monthly amortization')+
 card('City Capital terms','<div class="fields two">'+field('Overall stated interest (%)','finance.cityRate',{max:100,step:.01})+field('Paid annual interest (%)','finance.cityPaid',{max:100,step:.01,hint:'Illustrative current cash-pay rate; adjust for actual term sheet.'})+field('Initial maturity (years)','finance.cityTerm',{min:1,step:1})+field('Illustrative extension (years)','finance.extension',{step:1})+field('Closing year','finance.closingYear',{min:1900,max:2200,step:1})+field('Maximum City Capital ($)','finance.cityLimit',{hint:'0 = no cap. Enter program or approved funding limit.'})+'</div>'+stat('Original maturity','cityMaturity')+stat('Balloon at initial maturity','cityBalloon','total')+stat('Extended maturity (if approved)','extendedMaturity')+stat('Balloon after illustrative extension','extendedBalloon'),'Subordinate, interest-only current pay; deferred interest compounds monthly')+'</div>'+
 card('Debt sizing', '<div class="gridEqual"><div>'+ (mode==='manual'?'<div class="fields two">'+field('New bank debt ($)','finance.manualBank')+field('New City Capital ($)','finance.manualCity')+'</div>':'<div class="callout">Auto-size maximizes funded uses within combined DSCR and optional loan caps, then maximizes senior bank debt among feasible funding mixes.</div>')+
 stat('Underwritten NOI','noi')+stat('Maximum new debt service','capacity')+stat('New bank debt','bank','total')+stat('City Capital required to close remaining need','cityNeed')+stat('New City Capital modeled','city','total')+stat('City Capital per dwelling unit','cityPerUnit')+'</div><div>'+stat('Bank annual debt service','bankDS')+stat('City annual paid interest','cityDS')+stat('Retained debt service','existingDS')+stat('Combined annual debt service','ds','total')+stat('Actual combined DSCR','actualDSCR','total')+stat('Annual cash flow after debt service','cashflow')+stat('Remaining funding gap / (surplus)','gap','total')+'</div></div><div id="capitalStack"></div>', 'Set debt manually or use the coverage-constrained solver.',toggle)+
 '<div class="callout">Illustrative only. The City balloon uses the difference between the overall and paid interest rates, compounded monthly on principal, assuming paid interest is based on original principal. An extension is not automatic; confirm the actual note, servicing fees, AFR, deferred-interest treatment and extension authority. This model does not enforce program-specific LTV, I/E or subsidy limits unless entered as loan caps.</div>'+
 '<div class="source-links"><a href="https://www.nyc.gov/site/hpd/services-and-information/loan-program-finder.page" target="_blank" rel="noopener">HPD loan program finder</a><a href="https://www.nyc.gov/assets/hpd/downloads/pdfs/services/lihtc-preservation-year-15-program-term-sheet.pdf" target="_blank" rel="noopener">LIHTC preservation terms</a></div>';
}
function yearLabel(y){return y===null?'None in horizon':'Year '+y}
function budgetWarnings(f){
 if(f.gap>1)return '<div class="callout error">Closing shortfall: '+money(f.gap)+'. Increase committed sources or reduce development uses; a balanced schedule is required before closing.</div>';
 if(f.gap<-1)return '<div class="callout warning">Sources exceed uses by '+money(-f.gap)+'. Adjust the funding amounts or identify additional eligible uses.</div>';
 return '<div class="callout">Sources and uses balance in the current model. This is a modeled funding stack, not a lender or City commitment.</div>';
}
function budget(){
 const uses=state.budget.uses.map((l,i)=>'<tr><td>'+input('budget.uses.'+i+'.label',{type:'text',cls:'text-input',aria:'Development use label'})+'</td><td>'+select('budget.uses.'+i+'.group',[['soft','Soft cost · contingency eligible'],['other','Other use · no soft contingency']],'Use category')+'</td><td>'+input('budget.uses.'+i+'.amount',{aria:l.label+' amount'})+'</td><td>'+btn('×','removebudgetuse','danger','data-i="'+i+'" aria-label="Remove development use"')+'</td></tr>').join('');
 const sources=state.budget.sources.map((l,i)=>'<tr><td>'+input('budget.sources.'+i+'.label',{type:'text',cls:'text-input',aria:'Funding source label'})+'</td><td>'+input('budget.sources.'+i+'.amount',{aria:l.label+' amount'})+'</td><td>'+btn('×','removebudgetsource','danger','data-i="'+i+'" aria-label="Remove funding source"')+'</td></tr>').join('');
 return head('Development budget','Itemize the costs at closing and the sources used to fund them. All amounts feed the financing model in real time.',btn('Export budget CSV','budgetcsv','small')+btn('Print budget','print','small'))+
 '<div id="budgetWarning"></div><section class="card"><div class="mini-stats">'+mini('Total development costs','uses')+mini('Total modeled sources','totalSources')+mini('Funding gap / (surplus)','gap')+mini('Uses per dwelling unit','usesPerUnit')+'</div><div id="capitalStack"></div></section>'+
 '<div class="gridEqual">'+card('Hard costs & refinancing',stat('Rehab hard costs (linked)','hard')+'<div class="fields two">'+field('Hard cost contingency (%)','finance.hardCont',{max:100,step:.1})+field('Existing debt payoff ($)','finance.existingPayoff')+field('Initial operating / other reserves ($)','finance.initialReserves')+field('Initial replacement reserve ($)','budget.initialReplacementReserve',{hint:'Funded at closing; starting balance of projected replacement reserve.'})+'</div>'+stat('Hard cost contingency','hardCont')+btn('Open replacement schedule →','goto','small','data-target="capital"'),'Near-term capital needs and existing obligations')+
 card('Soft costs & other uses','<div class="fields two">'+field('Soft cost contingency (%)','finance.softCont',{max:100,step:.1})+field('Unallocated soft costs ($)','finance.softCosts',{hint:'Existing lump sum, in addition to itemized soft costs below.'})+field('Unallocated other uses ($)','finance.otherUses',{hint:'Existing lump sum, in addition to itemized other uses below.'})+'</div>'+stat('Total soft costs (before contingency)','budgetSoft')+stat('Soft cost contingency','softCont')+stat('Other development uses','budgetOther')+stat('Total uses','uses','total'),'Developer fee and closing costs are itemized below.')+'</div>'+
 card('Detailed cost items',table(['Development use','Class','~Budget amount ($)',''],uses||'<tr><td colspan="4" class="empty">Add a line item.</td></tr>'),'Adjust line amounts and categories. Only soft costs receive the soft cost contingency.',btn('+ Add use','addbudgetuse','small primary'))+
 '<div class="gridEqual">'+card('Non-debt & other funding','<div class="fields two">'+field('Borrower equity ($)','finance.equity')+field('Existing reserves used ($)','finance.existingReserves')+field('Unallocated other sources ($)','finance.otherSources',{hint:'Existing aggregate; do not duplicate in detailed funding lines.'})+'</div>'+table(['Additional source','~Amount ($)',''],sources||'<tr><td colspan="3" class="empty">No additional sources.</td></tr>')+'<div class="actions" style="margin-top:10px">'+btn('+ Add source','addbudgetsource','small')+'</div>'+stat('Other modeled sources','nonDebt','total'),'Only enter sources available at closing; any debt with recurring payments belongs in retained debt service or the new debt terms.')+
 card('Permanent sources',stat('New senior bank loan','bank','total')+stat('New City Capital','city','total')+stat('Other funding sources','nonDebt')+stat('Total modeled sources','totalSources','total')+stat('Total development uses','uses')+stat('Funding gap / (surplus)','gap','total')+btn('Size or override debt →','goto','primary','data-target="finance"'),'Live debt sizing; manual override available in Financing.')+'</div>'+
 '<div class="callout">Developer fee, deferred developer fee, tax credit equity, grants and construction carry are manually entered; the model does not independently validate eligibility, developer fee limits or deferred fee repayment. Do not duplicate a cost or funding source.</div>';
}
function projectionControls(mortgageOnly=false){
 return '<div class="fields">'+field('Projection horizon (years)','projection.years',{min:1,max:60,step:1})+
 (mortgageOnly?'':field('Residential rent growth (%)','projection.rentGrowth',{min:-99,max:100,step:.1})+field('Other income growth (%)','projection.otherGrowth',{min:-99,max:100,step:.1})+field('M&O expense growth (%)','projection.expenseGrowth',{min:-99,max:100,step:.1})+field('Replacement reserve growth (%)','projection.reserveGrowth',{min:-99,max:100,step:.1})+field('Ongoing DSCR floor (×)','projection.coverageFloor',{min:.01,step:.01,hint:'Illustrative monitoring threshold; verify with applicable program.'} ))+
 field('Retained debt remaining term (years)','projection.retainedYears',{step:1,hint:'0 = assume regular payments throughout the projection.'})+field('Retained debt balloon ($)','projection.retainedBalloon',{hint:'Applied at the entered retained debt maturity only.'})+'</div><div class="check-row">'+check('projection.assumeExtension','Assume illustrative City Capital extension')+(mortgageOnly?'':check('projection.includeCapex','Model future replacements and reserve draws'))+'</div>';
}
function mortgage(){
 return head('Mortgage schedule','Annual debt-service and balance schedules for bank debt, City Capital and retained obligations.',btn('Export mortgage CSV','mortgagecsv','small')+btn('Print schedule','print','small'))+
 card('Loan schedule assumptions',projectionControls(true)+stat('Initial City maturity','cityMaturity')+stat('Extended maturity (if approved)','extendedMaturity')+'<div class="callout">Bank amortization is calculated monthly and aggregated by year. City current-pay interest is applied to the original principal; deferred interest compounds monthly. No refinancing proceeds are assumed. Balances are shown after scheduled repayment, whether or not the cash flow can cover it.</div>','Year 0 = modeled closing. Year 1 = first full year after closing.')+
 '<div class="card"><div class="mini-stats">'+mini('Bank interest in horizon','bankInterestTotal')+mini('City deferred interest in horizon','cityDeferredTotal')+mini('Total balloons in horizon','totalBalloons')+mini('First balloon','firstBalloon')+'</div><div class="mini-stats" style="margin-top:12px">'+mini('Bank balance at horizon end','remainingBank')+mini('City balance at horizon end','remainingCity')+'</div></div>'+
 '<div id="mortgageRows"></div><div class="callout">Retained loans have only the annual payment and optional maturity balloon entered here; their opening balance, rate and amortization are not modeled. If no term is entered, retained payments continue throughout the horizon.</div>'+btn('Review projected cash flow →','goto','primary','data-target="cash"');
}
function scheduleTable(headers,rows,fn){
 return '<div class="schedule">'+table(headers,rows.map(y=>'<tr class="'+(y.balloons>.01?'maturity-row':'')+'">'+fn(y).map((v,i)=>'<td class="'+(i?'num':'')+'">'+(typeof v==='object'?'<span class="'+esc(v.cls||'')+'">'+esc(v.text)+'</span>':esc(v))+'</td>').join('')+'</tr>').join(''))+'</div>';
}
function mval(v){return Math.abs(v)<.005?'—':money(v)}
function mortgageTable(m){
 const rows=m.rows,year=y=>'Y'+y.year+' · '+y.calendarYear;
 return card('Senior bank mortgage',scheduleTable(['Year','~Opening principal','~Interest','~Scheduled principal','~Regular payment','~Balloon due','~Closing balance'],rows,y=>[year(y),mval(y.bankOpen),mval(y.bankInterest),mval(y.bankPrincipal),mval(y.bankPayment),mval(y.bankBalloon),mval(y.bankEnd)]),'Scheduled principal excludes the balloon.')+
 card('City Capital mortgage',scheduleTable(['Year','~Opening balance','~Paid interest','~Deferred accrual','~Balloon due','~Closing balance'],rows,y=>[year(y),mval(y.cityOpen),mval(y.cityPaid),mval(y.cityDeferred),mval(y.cityBalloon),mval(y.cityEnd)]),'Unpaid interest increases outstanding balance until initial or explicitly assumed extended maturity.')+
 card('Combined annual debt payments',scheduleTable(['Year','~Bank P&I','~City current pay','~Retained payments','~Regular debt service','~Bank balloon','~City balloon','~Retained balloon','~All payments'],rows,y=>[year(y),mval(y.bankPayment),mval(y.cityPaid),mval(y.retainedDS),mval(y.regularDS),mval(y.bankBalloon),mval(y.cityBalloon),mval(y.retainedBalloon),mval(y.totalDebtPayment)]),'Highlighted rows contain balloon obligations.');
}
function projectionWarnings(p,m,f,compact=false){
 const w=[];
 if(f.gap>1)w.push(['error','Closing funding gap: '+money(f.gap)+'. Projection assumes the closing uses are funded.']);
 if(!f.coverageOK)w.push(['error','Year 1 combined DSCR does not meet the entered closing target.']);
 if(p.year15&&p.year15.belowFloor)w.push(['warning','Year 15 DSCR is '+ratio(p.year15.dscr)+', below the '+num(state.projection.coverageFloor,2)+'× monitoring floor.']);
 if(p.firstBelowFloor!==null)w.push(['warning','First projected DSCR below the monitoring floor: Year '+p.firstBelowFloor+'.']);
 if(p.firstNegativeOperating!==null)w.push(['error','Regular cash flow after reserve deposits turns negative in Year '+p.firstNegativeOperating+'.']);
 if(p.firstNegativeNet!==null)w.push(['error','First negative annual net cash flow after modeled replacements and balloons: Year '+p.firstNegativeNet+'.']);
 if(m.firstBalloon!==null)w.push(['warning','First balloon is due in Year '+m.firstBalloon+'. No refinance proceeds are assumed.']);
 if(!state.projection.includeCapex)w.push(['warning','Future replacement outlays are excluded from net cash flow in this scenario.']);
 if(state.projection.retainedYears===0&&state.projection.retainedBalloon>0)w.push(['warning','Retained balloon is not included until a maturity year is entered.']);
 if(state.projection.assumeExtension)w.push(['warning','City Capital extension is assumed for this scenario only; approval is not guaranteed.']);
 if(!w.length)w.push(['','No modeled negative cash flow or coverage-floor breach within the selected horizon.']);
 return (compact?w.slice(0,2):w).map(([cls,t])=>'<div class="callout '+cls+'">'+esc(t)+'</div>').join('');
}
function cash(){
 return head('Cash flow & feasibility','Project operations and debt service over time. Confirm that annual cash remains positive after reserve contributions and scheduled payments.',btn('Export cash flow CSV','cashcsv','small')+btn('Print cash flow','print','small'))+
 card('Projection assumptions',projectionControls(false)+'<p class="subtle">Year 1 starts with your stabilized rent roll and operating expenses. All base M&O categories trend at the same entered rate; vacancy remains constant. The default 2% income and 3% expense escalation are illustrative HPD-style assumptions.</p>')+
 '<div id="cashWarning"></div><div class="card"><div class="mini-stats">'+mini('Year 1 operating cash flow','year1Operating')+mini('Year 15 DSCR','year15DSCR')+mini('Minimum projected DSCR','minDSCR')+mini('First negative net year','firstNegNet')+'</div><div class="mini-stats" style="margin-top:12px">'+mini('Year 15 operating cash flow','year15Cash')+mini('Cumulative net cash flow','projectionCumulative')+mini('Unfunded replacement costs','unfundedCapex')+mini('Ending replacement reserve','endingReserve')+'</div></div>'+
 card('Projected annual cash flow','<div id="cashChart"></div><div class="legend"><span><i style="background:#78aaa3"></i>Operating cash flow after deposits and regular debt service</span><span><i style="background:#2f6765"></i>Net cash flow after all modeled payments</span><span><i style="background:#be5751"></i>Negative cash flow</span></div>','Hover on a bar to see its year and amount. Includes balloon maturities.')+
 '<div id="cashRows"></div><div class="callout">Cash flow is before income taxes, owner distributions and any cash flow sweeps not separately modeled. Replacement reserve draws first satisfy scheduled replacement needs, with any uncovered amount deducted from cash flow. Operating reserves and cumulative cash are not automatically released to fill deficits. A negative year may be coverable by prior cash accumulation or other funding, but modeled cumulative net cash flow is not a verified unrestricted cash balance. Positive annual cash flow does not guarantee refinancing or continued regulatory compliance.</div><div class="source-links"><a href="https://www.nyc.gov/assets/hpd/downloads/pdfs/services/lihtc-preservation-year-15-program-term-sheet.pdf" target="_blank" rel="noopener">HPD Year 15 preservation terms</a></div>';
}
function cashTable(p){
 const rows=p.rows,year=y=>'Y'+y.year+' · '+y.calendarYear;
 const cf=v=>({text:money(v),cls:v<-.01?'cash-negative':v>.01?'cash-positive':''});
 return card('Stabilized operations & recurring coverage',scheduleTable(['Year','~Gross rent','~Vacancy','~Other income','~EGI','~M&O','~NOI before reserve','~Reserve deposit','~Underwritten NOI','~Regular debt service','~DSCR','~Operating cash flow'],rows,y=>[year(y),money(y.gross),money(y.vacancy),money(y.other),money(y.egi),money(y.opex),money(y.noiBefore),money(y.deposit),money(y.noi),money(y.regularDS),{text:ratio(y.dscr),cls:y.belowFloor?'cash-negative':''},cf(y.operatingCF)]),'The DSCR denominator excludes non-recurring balloon payments; they are shown below.')+
 card('Replacement reserve & cash flows after all modeled payments',scheduleTable(['Year','~Operating cash flow','~Forecast replacement cost','~Opening reserve','~Deposit','~Reserve draw','~Ending reserve','~Uncovered replacement','~Balloon due','~Net cash flow','~Cumulative net'],rows,y=>[year(y),cf(y.operatingCF),mval(y.capex),mval(y.reserveOpen),mval(y.deposit),mval(y.reserveDraw),mval(y.reserveEnd),mval(y.unfundedCapex),mval(y.balloons),cf(y.net),cf(y.cumulative)]),'If the capex switch is off, forecast costs are shown for reference but excluded from reserve draws and net cash flow.');
}
function cashChart(p){
 const max=Math.max(1,...p.rows.flatMap(y=>[Math.abs(y.operatingCF),Math.abs(y.net)]));
 const bar=(y,v,kind)=>'<span class="cfbar '+kind+(v<0?' negative':'')+'" style="height:'+Math.max(0.2,Math.abs(v)/max*50)+'%;'+(v>=0?'bottom':'top')+':50%" title="Year '+y.year+' • '+(kind==='op'?'Operating':'Net')+' '+money(v)+'"></span>';
 return '<div class="cf-graph"><div class="cf-axis"><span>'+money(max)+'</span><span>$0</span><span>'+money(-max)+'</span></div><div class="cf-bars" aria-label="Projected annual cash flow, positive and negative">'+p.rows.map(y=>'<div class="cf-col">'+bar(y,y.operatingCF,'op')+bar(y,y.net,'net')+((y.year===1||y.year%5===0||y.year===p.rows.length)?'<label>'+y.year+'</label>':'')+'</div>').join('')+'</div></div>';
}
function render(){
 result=UW.calculate(state);$('#projectName').value=state.project;
 $('#tabs').innerHTML=tabs.map(([id,label])=>'<button data-action="goto" data-target="'+id+'" class="'+(tab===id?'active':'')+'" aria-current="'+(tab===id?'page':'false')+'">'+label+'</button>').join('');
 $('#view').innerHTML=({overview,rent,capital,expenses,budget,finance,mortgage,cash})[tab]();
 updateLive(false);
}
function warnings(f,e){
 let w=[];if(e.noi<0)w.push(['error','Negative underwritten NOI. The project cannot support additional current-pay debt.']);
 if(!f.coverageOK)w.push(['error','Combined debt service does not meet the target '+num(f.dscr,2)+'× DSCR.']);
 if(f.gap>1)w.push(['warning','Funding gap of '+money(f.gap)+' remains. Consider additional non-debt sources, reduced costs or revised financing terms.']);
 if(f.gap<-1)w.push(['warning','Sources exceed uses by '+money(-f.gap)+'. Reduce the modeled loan or other sources.']);
 if(!f.bankCapOK||!f.cityCapOK)w.push(['error','A modeled loan exceeds its entered financing cap.']);
 if(state.finance.cityPaid>state.finance.cityRate)w.push(['warning','Paid City interest exceeds its stated overall interest. Confirm the fee and interest terms; no deferred interest is assumed.']);
 if(state.finance.bankTerm>state.finance.bankAmort)w.push(['warning','Bank maturity is later than full amortization; modeled balloon is zero.']);
 if(!w.length)w.push(['','Sources and uses balance and combined coverage meets the target under these assumptions.']);
 return w.map(([cls,t])=>'<div class="callout '+cls+'">'+esc(t)+'</div>').join('');
}
function updateLive(recalc=true,source=null){
 if(recalc)result=UW.calculate(state);const {r,e,c,b,f,m,p}=result;
 const kpis=[
 ['Residential units',num(r.units),num(r.buildings.length)+' buildings · '+num(r.rooms)+' rooms',false],
 ['Year 1 NOI',money(e.noi),state.assumptions.managementReserve?'After replacement reserve':'Before replacement reserve',e.noi<0],
 ['New bank debt',money(f.bank),'At '+num(f.dscr,2)+'× target DSCR',false],
 ['New City Capital',money(f.city),money(f.subsidyPerUnit)+' / unit',false],
 ['Actual DSCR',ratio(f.actualDSCR),f.gap>1?money(f.gap)+' funding gap':(f.gap<-1?money(-f.gap)+' surplus':'Sources and uses balanced'),!f.coverageOK||f.gap>1]
 ];
 $('#kpis').innerHTML=kpis.map(([l,v,d,a])=>'<div class="kpi '+(a?'alert':'')+'"><div class="k-label">'+esc(l)+'</div><strong>'+esc(v)+'</strong><small>'+esc(d)+'</small></div>').join('');
 let o={buildingCount:num(r.buildings.length),units:num(r.units),rooms:num(r.rooms),monthly:money(r.monthly),gross:money(r.gross),vacancy:'−'+money(r.vacancy),other:money(r.other),egi:money(r.egi),avgrent:money(r.units?r.monthly/r.units:0),
 opex:money(e.operating),beforeReserve:money(e.beforeReserve),reserve:money(e.reserve),noi:money(e.noi),allCosts:money(e.allCosts),opexunit:money(r.units?e.operating/r.units:0),ie:e.operating?ratio(r.egi/e.operating):'—',
 hard:money(c.hard),annualized:money(c.annualized),future:money(c.future),hardCont:money(f.hardCont),softCont:money(f.softCont),
 uses:money(f.uses),bank:money(f.bank),city:money(f.city),nonDebt:money(f.nonDebt),gap:money(Math.abs(f.gap)<.5?0:f.gap),need:money(f.need),capacity:money(f.capacity),standalone:money(f.standalone),constant:num(f.k*100,2)+'%',bankBalloon:money(f.bankBalloon),cityBalloon:money(f.cityBalloon),extendedBalloon:money(f.extendedBalloon),cityMaturity:f.cityMaturity,extendedMaturity:f.extendedMaturity,cityNeed:money(f.cityNeed),cityPerUnit:money(f.subsidyPerUnit),bankDS:money(f.bankDS),cityDS:money(f.cityDS),existingDS:money(state.finance.existingDS),ds:money(f.ds),actualDSCR:ratio(f.actualDSCR),cashflow:money(f.cashflow)};
 Object.assign(o,{budgetSoft:money(b.softCosts),budgetOther:money(b.otherCosts),budgetReplacement:money(b.initialReplacement),totalSources:money(f.sources),usesPerUnit:money(r.units?f.uses/r.units:0),bankInterestTotal:money(m.bankInterest),bankPrincipalTotal:money(m.bankPrincipal),cityDeferredTotal:money(m.cityDeferred),totalBalloons:money(m.totalBalloons),remainingBank:money(m.remainingBank),remainingCity:money(m.remainingCity),firstBalloon:m.firstBalloon===null?'None in horizon':'Year '+m.firstBalloon,
 year15DSCR:p.year15?ratio(p.year15.dscr):'Not projected',year15Cash:p.year15?money(p.year15.operatingCF):'Not projected',minDSCR:ratio(p.minDSCR),minDSCRYear:p.minDSCRYear===null?'—':'Year '+p.minDSCRYear,firstNegOperating:yearLabel(p.firstNegativeOperating),firstNegNet:yearLabel(p.firstNegativeNet),firstBelowFloor:yearLabel(p.firstBelowFloor),year1Operating:money(p.rows[0].operatingCF),year1Net:money(p.rows[0].net),projectionCumulative:money(p.cumulative),endingReserve:money(p.endingReserve),unfundedCapex:money(p.totalUnfundedCapex)});
 r.buildings.forEach((b,i)=>{
   o['b'+i+'units']=num(b.units);o['b'+i+'rooms']=num(b.rooms);o['b'+i+'monthly']=money(b.monthly);o['b'+i+'annual']=money(b.monthly*12);
   b.rows.forEach((row,j)=>{const k='r'+i+'_'+j;o[k+'default']=money(UW.n(state.rents[row.bedrooms]));o[k+'rent']=money(UW.rentFor(state,row));o[k+'monthly']=money(UW.rentFor(state,row)*UW.int(row.count));});
 });
 c.lines.forEach((l,i)=>{o['c'+i+'remain']=num(l.remaining);o['c'+i+'cost']=money(l.cost);o['c'+i+'scope']=l.include?(l.inScope?'Fund now':'Future'):'Excluded'});
 e.lines.forEach(l=>{o['basis'+l.key]=l.key==='management'?money(l.basisValue*100):num(l.basisValue);o['std'+l.key]=l.key==='management'?num(l.standard,2)+'%':money(l.standard);o['exp'+l.key]=money(l.annual);});
 document.querySelectorAll('[data-out]').forEach(el=>{const k=el.dataset.out;el.textContent=o[k]??'—';if(/^c\d+scope$/.test(k))el.className='pill '+(o[k]==='Fund now'?'':o[k]==='Future'?'future':'warn');if(k==='gap')el.classList.toggle('bad',f.gap>1);if(k==='actualDSCR')el.classList.toggle('bad',!f.coverageOK);if(k==='noi'||k==='cashflow')el.classList.toggle('bad',(k==='noi'?e.noi:f.cashflow)<0)});
 document.querySelectorAll('[data-rate-key]').forEach(el=>{if(el===source)return;const line=e.lines.find(x=>x.key===el.dataset.rateKey);if(!line)return;if(el.type==='range'&&line.rate>Number(el.max))el.max=Math.ceil(line.rate*1.5);el.value=round(line.rate)});
 if(source?.dataset.path?.startsWith('customExpenses.')&&source.dataset.path.endsWith('.amount'))document.querySelectorAll('[data-path="'+source.dataset.path+'"]').forEach(el=>{if(el!==source){if(el.type==='range'&&UW.n(source.value)>Number(el.max))el.max=UW.n(source.value)*2;el.value=source.value}});
 const warn=warnings(f,e);['#overviewWarning','#financeWarning'].forEach(id=>{if($(id))$(id).innerHTML=warn});
 const stack=$('#capitalStack');if(stack){
   const values=[['Bank',f.bank,'#2f6765'],['City',f.city,'#83b6ae'],['Other sources',f.nonDebt,'#c0d2d5'],['Gap',Math.max(0,f.gap),'#daae65']];
   const total=UW.sum(values.map(a=>a[1]))||1; stack.innerHTML='<div class="stacked" aria-label="Capital sources">'+values.map(([name,v,color])=>'<div title="'+name+': '+money(v)+'" style="width:'+v/total*100+'%;background:'+color+'"></div>').join('')+'</div><div class="legend">'+values.map(([name,v,color])=>'<span><i style="background:'+color+'"></i>'+name+' '+money(v)+'</span>').join('')+'</div>';
 }
 if($('#forecastChart')){
   const max=Math.max(1,...c.forecast.map(y=>y.cost));
   $('#forecastChart').innerHTML='<div class="chart" aria-label="Replacement cost by forecast year">'+c.forecast.map(y=>'<div class="bar-col" title="Year '+y.year+': '+money(y.cost)+'"><i style="height:'+y.cost/max*100+'%"></i>'+((y.year%5===0||y.year===c.forecast.length-1)?'<label>'+y.year+'</label>':'')+'</div>').join('')+'</div>';
   const forecastOpen=$('#forecastTable details')?.open;$('#forecastTable').innerHTML='<details '+(forecastOpen?'open':'')+'><summary style="cursor:pointer;color:var(--teal)">View year-by-year forecast</summary>'+table(['Year','~Replacement events','~Nominal cost'],c.forecast.map(y=>'<tr><td>'+y.year+'</td><td class="num">'+y.count+'</td><td class="num">'+money(y.cost)+'</td></tr>').join(''))+'</details>';
 }
 if($('#mortgageRows'))$('#mortgageRows').innerHTML=mortgageTable(m);
 if($('#cashRows'))$('#cashRows').innerHTML=cashTable(p);
 if($('#cashChart'))$('#cashChart').innerHTML=cashChart(p);
 if($('#cashWarning'))$('#cashWarning').innerHTML=projectionWarnings(p,m,f);
 if($('#projectionOverview'))$('#projectionOverview').innerHTML=projectionWarnings(p,m,f,true);
 if($('#budgetWarning'))$('#budgetWarning').innerHTML=budgetWarnings(f);

}
function changeInput(el){
 if(!el.dataset.path)return;
 const path=el.dataset.path;
 let v;
 if(el.type==='checkbox')v=el.checked;
 else if(el.type==='number'||el.type==='range'){
   if(el.value===''&&el.dataset.nullable)v=null;
   else {v=el.min!==''&&Number(el.min)<0?(Number.isFinite(Number(el.value))?Number(el.value):0):UW.n(el.value);if(el.min!=='')v=Math.max(v,Number(el.min));if(el.max!==''&&el.type!=='range')v=Math.min(v,Number(el.max));if(el.step==='1')v=Math.floor(v);}
 }else v=el.value;
 set(path,v);updateLive(true,el);save();
}
document.addEventListener('input',e=>{if(e.target.matches('[data-path]'))changeInput(e.target)});
document.addEventListener('change',e=>{
 const el=e.target;if(!el.matches('[data-path]'))return;changeInput(el);
 if(el.type==='number'&&el.value!==''&&Number(el.value)!==val(el.dataset.path)&&val(el.dataset.path)!==null)el.value=val(el.dataset.path);
 if(el.dataset.rateKey&&el.value===''&&el.type==='number'){const l=result.e.lines.find(x=>x.key===el.dataset.rateKey);el.value=round(l.rate)}
 // Update derived bedroom default fields and building option labels when structure changes.
 if(el.dataset.path.endsWith('.bedrooms')||el.dataset.path.endsWith('.name')&&el.dataset.path.startsWith('buildings.'))render();
});
const csvCell=x=>{let s=String(x??'');if(typeof x==='string'&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
function csv(name,rows){dl(fname()+'_'+name+'.csv','\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
function exports(type){
 const {r,e,c,b,f,m,p}=result;
 if(type==='rentcsv')csv('rent_roll',[['Building','Unit/group','Units','Bedrooms','Default monthly rent','Override monthly rent','Applied monthly rent','Total monthly rent','Annual rent'],...state.buildings.flatMap(b=>b.rows.map(row=>[b.name,row.label,row.count,row.bedrooms,state.rents[row.bedrooms]??0,row.rent,UW.rentFor(state,row),UW.rentFor(state,row)*row.count,UW.rentFor(state,row)*row.count*12]))]);
 if(type==='capcsv')csv('replacement_costs',[['Building','Component','Quantity','Cost/item','Life years','Age years','Remaining years','Include','Total replacement cost','Funded hard costs'],...c.lines.map(l=>[state.buildings.find(b=>b.id===l.buildingId)?.name??'Project-wide',l.name,l.qty,l.unitCost,l.life,l.age,l.remaining,l.include,l.cost,l.inScope?l.cost:0]),['Total hard costs','','','','','','','','',c.hard],[],['Forecast year','Events','Nominal costs'],...c.forecast.map(y=>[y.year,y.count,y.cost])]);
 if(type==='expcsv')csv('operating_expenses',[['Category','Basis','Basis quantity','CPC rate','Applied rate','Annual cost'],...e.lines.map(l=>[l.label,l.basis,l.basisValue,l.standard,l.rate,l.annual]),['Operating costs','','','','',e.operating],['Reserve','','','','',e.reserve],['Underwritten NOI','','','','',e.noi]]);
 const financeRows=[['USES','Amount'],['Rehab hard costs',c.hard],['Hard contingency',f.hardCont],['Unallocated soft costs',state.finance.softCosts],...b.custom.filter(l=>l.group==='soft').map(l=>[l.label,l.amount]),['Soft contingency',f.softCont],['Existing payoff',state.finance.existingPayoff],['Initial operating / other reserves',state.finance.initialReserves],['Initial replacement reserve',b.initialReplacement],['Unallocated other uses',state.finance.otherUses],...b.custom.filter(l=>l.group!=='soft').map(l=>[l.label,l.amount]),['Total uses',f.uses],[],['SOURCES','Amount'],['Equity',state.finance.equity],['Reserves used',state.finance.existingReserves],['Unallocated other sources',state.finance.otherSources],...b.extraSources.map(l=>[l.label,l.amount]),['Bank debt',f.bank],['City Capital',f.city],['Total sources',f.sources],['Funding gap (negative = surplus)',f.gap],[],['FINANCING METRICS','Value'],['Target DSCR',f.dscr],['Combined DSCR',f.actualDSCR],['Annual bank DS',f.bankDS],['Annual city DS',f.cityDS],['Retained DS',state.finance.existingDS],['Combined DS',f.ds],['City Capital needed',f.cityNeed],['Bank maturity balloon',f.bankBalloon],['City maturity',f.cityMaturity],['City balloon',f.cityBalloon],['Extended maturity (illustrative)',f.extendedMaturity],['Extended city balloon',f.extendedBalloon]];
 if(type==='budgetcsv')csv('development_budget',financeRows);
 if(type==='mortgagecsv')csv('mortgage_schedule',[['Year','Calendar year','Bank opening','Bank interest','Bank scheduled principal','Bank scheduled debt service','Bank balloon','Bank closing','City opening (incl accrued)','City paid interest','City deferred accrued','City balloon','City closing','Retained annual debt service','Retained balloon','Regular debt service','All balloons','Total debt payments'],...m.rows.map(y=>[y.year,y.calendarYear,y.bankOpen,y.bankInterest,y.bankPrincipal,y.bankPayment,y.bankBalloon,y.bankEnd,y.cityOpen,y.cityPaid,y.cityDeferred,y.cityBalloon,y.cityEnd,y.retainedDS,y.retainedBalloon,y.regularDS,y.balloons,y.totalDebtPayment])]);
 if(type==='cashcsv')csv('cash_flow',[['Year','Calendar year','Gross rent','Vacancy','Other income','EGI','M&O','NOI before reserve','Reserve deposit','NOI for DSCR','Bank debt service','City paid interest','Retained debt service','Regular total DS','DSCR','Operating cash flow after reserve','Scheduled replacements','Reserve opening','Reserve draws','Reserve ending','Unfunded replacements','Cash flow after replacements','Bank balloon','City balloon','Retained balloon','Total balloons','Net cash flow after all modeled outflows','Cumulative net cash flow'],...p.rows.map(y=>[y.year,y.calendarYear,y.gross,y.vacancy,y.other,y.egi,y.opex,y.noiBefore,y.deposit,y.noi,y.bankPayment,y.cityPaid,y.retainedDS,y.regularDS,y.dscr,y.operatingCF,y.capex,y.reserveOpen,y.reserveDraw,y.reserveEnd,y.unfundedCapex,y.afterCapex,y.bankBalloon,y.cityBalloon,y.retainedBalloon,y.balloons,y.net,y.cumulative])]);

 if(type==='financecsv')csv('financing',financeRows);
 if(type==='summarycsv')csv('summary',[['Project',state.project],['Units',r.units],['Rooms',r.rooms],['Gross rent',r.gross],['Vacancy loss',r.vacancy],['Other income',r.other],['Effective gross income',r.egi],['Operating expenses',e.operating],['Reserve',e.reserve],['NOI',e.noi],['Cash flow',f.cashflow],[],...financeRows]);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]');if(!b)return;
 const a=b.dataset.action,i=Number(b.dataset.i),bi=Number(b.dataset.b),ri=Number(b.dataset.r);
 switch(a){
  case 'goto':tab=b.dataset.target;render();return;
  case 'addbuilding':state.buildings.push(UW.newBuilding(state.buildings.length+1));break;
  case 'removebuilding':if(!confirm('Remove this building and its rent rows? Its assigned replacement items will also be removed.'))return;state.components=state.components.filter(c=>c.buildingId!==state.buildings[bi].id);state.buildings.splice(bi,1);break;
  case 'addrow':state.buildings[bi].rows.push(UW.newRow(1,1));break;
  case 'addunit':{const row=UW.newRow(1,1);row.label='Unit '+(state.buildings[bi].rows.length+1);state.buildings[bi].rows.push(row);break;}
  case 'removerow':state.buildings[bi].rows.splice(ri,1);break;
  case 'addtype':{const keys=Object.keys(state.rents).map(Number),k=Math.max(-1,...keys)+1;state.rents[k]=0;break;}
  case 'addcap':state.components.push(UW.newComponent());break;
  case 'removecap':state.components.splice(i,1);break;
  case 'addbudgetuse':state.budget.uses.push({id:UW.uid(),label:'Additional cost',group:'soft',amount:0});break;
  case 'removebudgetuse':state.budget.uses.splice(i,1);break;
  case 'addbudgetsource':state.budget.sources.push({id:UW.uid(),label:'Additional source',amount:0});break;
  case 'removebudgetsource':state.budget.sources.splice(i,1);break;
  case 'addexpense':state.customExpenses.push({id:UW.uid(),label:'Custom expense',amount:0});break;
  case 'removecustom':state.customExpenses.splice(i,1);break;
  case 'resetexpense':delete state.expenses[b.dataset.key];break;
  case 'resetexpenses':if(!confirm('Reset all built-in expense rates, including taxes and other operating costs, to their CPC/project defaults? Custom expenses will stay.'))return;state.expenses={};break;
  case 'automode':state.finance.mode='auto';break;
  case 'manualmode':if(state.finance.mode==='auto'){state.finance.manualBank=round(result.f.bank);state.finance.manualCity=round(result.f.city)}state.finance.mode='manual';break;
  case 'print':window.print();return;
  default:if(a.endsWith('csv')){exports(a);return;}return;
 }
 save();render();
});
$('#export').addEventListener('click',()=>{dl(fname()+'.json',JSON.stringify(state,null,2),'application/json');toast('Model exported')});
$('#import').addEventListener('click',()=>$('#importFile').click());
$('#importFile').addEventListener('change',async e=>{
 const file=e.target.files[0];if(!file)return;
 try{const next=validate(JSON.parse(await file.text()));if(confirm('Replace current browser model with this imported model?')){state=next;save();render();toast('Model imported')}}catch(error){alert('Could not import: '+error.message)} e.target.value='';
});
$('#newModel').addEventListener('click',()=>{if(confirm('Start a blank model? Export your current model first if you need a copy.')){const d=UW.demo();d.project='New preservation project';d.buildings=[];d.rents=Object.fromEntries(Object.keys(d.rents).map(k=>[k,0]));d.components=[];d.assumptions.otherIncome=0;d.expenses={};d.customExpenses=[];d.budget=UW.budgetDefaults();d.projection=UW.projectionDefaults();['softCosts','existingPayoff','initialReserves','otherUses','equity','existingReserves','otherSources','existingDS'].forEach(k=>d.finance[k]=0);state=d;tab='rent';save();render();toast('New model created')}});
$('#reset').addEventListener('click',()=>{if(confirm('Reset to the fictional demo? Export your current model first if you need a copy.')){state=UW.demo();tab='overview';save();render();toast('Demo restored')}});
render();

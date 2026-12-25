/* Basepath underwriting engine. No dependencies. Works in browser and Node. */
(function(root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.UW = engine;
})(typeof globalThis === 'object' ? globalThis : this, function(){
  'use strict';
  const n = v => Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0;
  const int = v => Math.floor(n(v));
  const pct = v => Math.min(100,n(v))/100;
  const sum = a => a.reduce((x,y)=>x+y,0);
  const uid = () => Math.random().toString(36).slice(2,10)+Date.now().toString(36);
  const newRow = (br=1,count=1) => ({id:uid(),label:'',bedrooms:br,count,rent:null});
  const newBuilding = (number=1) => ({id:uid(),name:'Building '+number,heat:'coned',hotWater:'coned',electric:'walkup',elevators:0,union:false,audited:false,cooling:false,rows:[newRow()]});
  const newComponent = (buildingId='all') => ({id:uid(),buildingId,name:'New component',qty:1,unitCost:0,life:20,age:20,include:true});
  const M = [
    {key:'management',label:'Property management',basis:'% of EGI',rate:6.5,detail:'6.5%; 8% for co-ops, LIHTC and supportive housing'},
    {key:'payroll',label:'Staff payroll',basis:'$/unit',detail:'$1,785 standard; $2,310 union / prevailing wage'},
    {key:'cleaning',label:'Cleaning & pest control',basis:'$/room',rate:160},
    {key:'heat',label:'Space heating / oil heat + DHW',basis:'$/room',detail:'Calculated by building fuel; oil includes domestic hot water'},
    {key:'hotWater',label:'Domestic hot water',basis:'$/room',detail:'Zero when oil combined heat and hot water is selected'},
    {key:'electric',label:'Common-area power',basis:'$/room',detail:'$225 walk-up; $250 elevator'},
    {key:'water',label:'Water & sewer',basis:'$/room',rate:355},
    {key:'insurance',label:'Insurance',basis:'$/unit',detail:'$2,300 for smaller buildings; $2,070 for larger buildings'},
    {key:'elevators',label:'Elevator maintenance',basis:'$/cab',rate:10000},
    {key:'repairs',label:'Routine repairs & maintenance',basis:'$/unit',rate:1315},
    {key:'legal',label:'Legal',basis:'$/unit',rate:380},
    {key:'accounting',label:'Accounting / audit',basis:'$/building',detail:'$2,100 small; $4,200 large; $15,000 audited'},
    {key:'benchmarking',label:'Energy benchmarking',basis:'$/building',rate:600},
    {key:'electricAdder',label:'Electric building allowance',basis:'$/eligible room',rate:100},
    {key:'cooling',label:'Owner-paid apartment cooling',basis:'$/eligible room',rate:113,detail:'Do not enable for PB Section 8 units'},
    {key:'tax',label:'Real estate taxes (after exemption)',basis:'$/year',rate:0,detail:'Project-specific actual; not a CPC benchmark'},
    {key:'other',label:'Other operating costs',basis:'$/year',rate:0,detail:'Project-specific allowance'},
    {key:'reserve',label:'Replacement reserve deposit',basis:'$/unit',rate:375,detail:'Annual contribution; deducted separately for debt sizing'}
  ];
  const budgetDefaults = () => ({
    initialReplacementReserve:0,
    uses:[
      {id:uid(),label:'Architecture & engineering',group:'soft',amount:0},
      {id:uid(),label:'IPNA / environmental / appraisal',group:'soft',amount:0},
      {id:uid(),label:'Legal & accounting',group:'soft',amount:0},
      {id:uid(),label:'Permit & filing fees',group:'soft',amount:0},
      {id:uid(),label:'Construction-period financing / carry',group:'other',amount:0},
      {id:uid(),label:'Lender, title & closing fees',group:'other',amount:0},
      {id:uid(),label:'Developer fee',group:'other',amount:0},
      {id:uid(),label:'Acquisition / consideration',group:'other',amount:0}
    ],
    sources:[
      {id:uid(),label:'Deferred developer fee',amount:0},
      {id:uid(),label:'Grant / additional subsidy',amount:0},
      {id:uid(),label:'Tax credit equity / other capital',amount:0}
    ]
  });
  const projectionDefaults = () => ({years:40,rentGrowth:2,otherGrowth:2,expenseGrowth:3,reserveGrowth:3,coverageFloor:1.05,assumeExtension:false,includeCapex:true,retainedYears:0,retainedBalloon:0});
  const demo = () => {
    const b1={...newBuilding(1),name:'Maple Court',rows:[newRow(0,6),newRow(1,24),newRow(2,18),newRow(3,6)],elevators:1,electric:'elevator',audited:true};
    const b2={...newBuilding(2),name:'Juniper House',rows:[newRow(1,15),newRow(2,9)],heat:'national',hotWater:'national'};
    const components=[
      [b1.id,'Roof membrane',1,190000,25,25],
      [b1.id,'Boiler plant',1,260000,25,25],
      [b1.id,'Elevator modernization',1,275000,25,24],
      [b1.id,'Windows',108,1200,30,24],
      [b2.id,'Roof & drainage',1,110000,25,25],
      [b2.id,'Heating distribution',1,155000,25,25],
      ['all','Unit interiors',78,12500,20,20],
      ['all','Plumbing risers',1,420000,40,30],
      ['all','Electrical service',1,240000,35,27]
    ].map(([buildingId,name,qty,unitCost,life,age])=>({...newComponent(buildingId),name,qty,unitCost,life,age}));
    const budget=budgetDefaults();
    [120000,85000,105000,40000,0,25000,50000,0].forEach((v,i)=>budget.uses[i].amount=v);
    budget.initialReplacementReserve=50000;
    return {version:1,budget,projection:projectionDefaults(),project:'Maple & Juniper Preservation',buildings:[b1,b2],
      rents:{0:1350,1:1650,2:1950,3:2300,4:2500,5:2750},
      assumptions:{vacancy:10,otherIncome:12000,managementType:'standard',managementReserve:true,rehabWindow:1,forecastYears:30,capInflation:2.5},
      components,expenses:{tax:{override:36000},other:{override:12000}},customExpenses:[],
      finance:{dscr:1.15,bankRate:6.25,bankAmort:30,bankTerm:30,cityRate:2.5,cityPaid:1,cityTerm:30,extension:10,closingYear:2027,hardCont:10,softCosts:0,softCont:5,existingPayoff:6000000,initialReserves:75000,otherUses:0,equity:250000,existingReserves:150000,otherSources:0,existingDS:0,bankLimit:0,cityLimit:0,mode:'auto',manualBank:0,manualCity:0}
    };
  };
  const rentFor = (s,row) => row.rent === null || row.rent === '' || row.rent === undefined ? n(s.rents[row.bedrooms]) : n(row.rent);
  function rentRoll(s) {
    let units=0,rooms=0,bedrooms=0,monthly=0; const types={};
    const buildings=s.buildings.map(b=>{
      let u=0,r=0,bd=0,m=0;
      b.rows.forEach(row=>{
        const c=int(row.count), br=int(row.bedrooms), rent=rentFor(s,row);
        u+=c;r+=c*(br+2);bd+=c*br;m+=c*rent;
        if(!types[br])types[br]={bedrooms:br,count:0,monthly:0};
        types[br].count+=c;types[br].monthly+=c*rent;
      });
      units+=u;rooms+=r;bedrooms+=bd;monthly+=m;
      return {...b,units:u,rooms:r,bedrooms:bd,monthly:m};
    });
    const gross=monthly*12, vacancy=gross*pct(s.assumptions.vacancy), other=n(s.assumptions.otherIncome);
    return {buildings,units,rooms,bedrooms,monthly,gross,vacancy,other,egi:gross-vacancy+other,types:Object.values(types).sort((a,b)=>a.bedrooms-b.bedrooms)};
  }
  function expenses(s, r=rentRoll(s)){
    const bs=r.buildings, unit=r.units, room=r.rooms, bc=bs.length, cab=sum(bs.map(b=>int(b.elevators)));
    const heatRates={coned:275,national:235,electric:285,oil:495,resident:28.5,none:0};
    const dhwRates={coned:180,national:160,electric:210,resident:0,none:0};
    const weighted=(denom,fn)=>denom?sum(bs.map(fn))/denom:0;
    const electricRooms=sum(bs.map(b=>b.heat==='electric'||b.hotWater==='electric'?b.rooms:0));
    const coolingRooms=sum(bs.map(b=>b.cooling?b.rooms:0));
    const bases={management:r.egi/100,payroll:unit,cleaning:room,heat:room,hotWater:room,electric:room,water:room,insurance:unit,elevators:cab,repairs:unit,legal:unit,accounting:bc,benchmarking:bc,electricAdder:electricRooms,cooling:coolingRooms,tax:1,other:1,reserve:unit};
    const rates={management:s.assumptions.managementType==='special'?8:6.5,
      payroll:weighted(unit,b=>b.units*(b.union?2310:1785)),
      heat:weighted(room,b=>b.rooms*(heatRates[b.heat]??0)),
      hotWater:weighted(room,b=>b.rooms*(b.heat==='oil'?0:dhwRates[b.hotWater]??0)),
      electric:weighted(room,b=>b.rooms*(b.electric==='elevator'?250:225)),
      insurance:weighted(unit,b=>b.units*(b.units<=20?2300:2070)),
      accounting:weighted(bc,b=>b.audited?15000:b.units<=20?2100:4200)};
    const lines=M.map(def=>{
      const basis=bases[def.key], standard=rates[def.key]??def.rate??0;
      const ov=s.expenses[def.key]?.override;
      const overridden=ov!==null&&ov!==undefined&&ov!=='';
      const rate=overridden?n(ov):standard;
      return {...def,standard,basisValue:basis,rate,overridden,annual:rate*basis,benchmark:standard*basis};
    });
    s.customExpenses.forEach(e=>lines.push({key:e.id,label:e.label,basis:'$/year',basisValue:1,standard:0,rate:n(e.amount),annual:n(e.amount),benchmark:0,custom:true,overridden:true}));
    const reserve=lines.find(x=>x.key==='reserve').annual;
    const operating=sum(lines.filter(x=>x.key!=='reserve').map(x=>x.annual));
    const beforeReserve=r.egi-operating;
    return {lines,operating,reserve,beforeReserve,noi:beforeReserve-(s.assumptions.managementReserve?reserve:0),allCosts:operating+reserve};
  }
  function capital(s){
    const window=int(s.assumptions.rehabWindow), years=Math.min(60,Math.max(1,int(s.assumptions.forecastYears))), escalation=pct(s.assumptions.capInflation);
    const forecast=Array.from({length:years+1},(_,year)=>({year,cost:0,count:0}));
    let hard=0,annualized=0; const lines=s.components.map(c=>{
      const life=Math.max(1,int(c.life)),remaining=Math.max(0,life-int(c.age)),cost=n(c.qty)*n(c.unitCost);
      const inScope=c.include&&remaining<=window;
      if(inScope)hard+=cost;
      if(c.include) {
        annualized+=cost/life;
        for(let y=inScope?0:remaining;y<=years;y+=life){forecast[y].cost+=cost*Math.pow(1+escalation,y);forecast[y].count++;}
      }
      return {...c,life,remaining,cost,inScope};
    });
    return {lines,hard,annualized,forecast,future:sum(forecast.filter(y=>y.year>0).map(y=>y.cost)),window};
  }
  function debtConstant(rate,years){
    const rm=pct(rate)/12, months=Math.max(1,int(years))*12;
    return rm===0 ? 12/months : 12*rm/(-Math.expm1(-months*Math.log1p(rm)));
  }
  function bankBalance(principal,rate,amort,term){
    const months=Math.max(1,int(amort))*12, paid=Math.min(months,int(term)*12);
    if(paid===months)return 0;
    const rm=pct(rate)/12;
    return rm===0 ? principal*(months-paid)/months : principal*(-Math.expm1(-(months-paid)*Math.log1p(rm)))/(-Math.expm1(-months*Math.log1p(rm)));
  }
  function developmentBudget(s,c=capital(s)){
    const f=s.finance,b=s.budget||budgetDefaults();
    const custom=(b.uses||[]).map(line=>({...line,amount:n(line.amount)}));
    const extraSources=(b.sources||[]).map(line=>({...line,amount:n(line.amount)}));
    const softCosts=n(f.softCosts)+sum(custom.filter(l=>l.group==='soft').map(l=>l.amount));
    const otherCosts=n(f.otherUses)+sum(custom.filter(l=>l.group!=='soft').map(l=>l.amount));
    const hardCont=c.hard*pct(f.hardCont),softCont=softCosts*pct(f.softCont),initialReplacement=n(b.initialReplacementReserve);
    const uses=c.hard+hardCont+softCosts+softCont+n(f.existingPayoff)+n(f.initialReserves)+initialReplacement+otherCosts;
    const nonDebt=n(f.equity)+n(f.existingReserves)+n(f.otherSources)+sum(extraSources.map(l=>l.amount));
    return {hard:c.hard,hardCont,softCosts,softCont,otherCosts,initialReplacement,uses,nonDebt,need:Math.max(0,uses-nonDebt),custom,extraSources};
  }
  function finance(s,r=rentRoll(s),e=expenses(s,r),c=capital(s)){
    const f=s.finance,dscr=Math.max(0.01,n(f.dscr)),k=debtConstant(f.bankRate,f.bankAmort),p=pct(f.cityPaid);
    const budget=developmentBudget(s,c),{hardCont,softCont,uses,nonDebt,need}=budget;
    const capacity=Math.max(0,e.noi/dscr-n(f.existingDS)), standalone=capacity/k;
    const bankCap=n(f.bankLimit)>0?n(f.bankLimit):Infinity,cityCap=n(f.cityLimit)>0?n(f.cityLimit):Infinity;
    // Lexicographic policy: fund as much need as possible within coverage/caps, then maximize bank.
    // Enumerate vertices of bounded 2-variable feasible LP, including all axes/constraint intersections.
    const B=Math.min(need,bankCap), C=Math.min(need,cityCap), eps=1e-5;
    const constraints=[[1,0,0],[0,1,0],[1,0,B],[0,1,C],[1,1,need],[k,p,capacity]];
    let best=[0,0];
    for(let i=0;i<constraints.length;i++)for(let j=i+1;j<constraints.length;j++){
      const [a,b,v]=constraints[i],[d,g,w]=constraints[j],det=a*g-b*d;
      if(Math.abs(det)<1e-12)continue;
      const x=(v*g-b*w)/det,y=(a*w-v*d)/det;
      if(x<-eps||y<-eps||x>B+eps||y>C+eps||x+y>need+eps||k*x+p*y>capacity+eps)continue;
      const q=[Math.max(0,x),Math.max(0,y)];
      if(q[0]+q[1]>best[0]+best[1]+eps||Math.abs(q[0]+q[1]-best[0]-best[1])<=eps&&q[0]>best[0])best=q;
    }
    const bank=f.mode==='manual'?n(f.manualBank):best[0],city=f.mode==='manual'?n(f.manualCity):best[1];
    const sources=nonDebt+bank+city, gap=uses-sources, bankDS=bank*k,cityDS=city*p,ds=bankDS+cityDS+n(f.existingDS);
    const actualDSCR=ds>0?e.noi/ds:null;
    const deferred=Math.max(0,pct(f.cityRate)-p),balloon=yrs=>city*Math.pow(1+deferred/12,int(yrs)*12);
    const cityNeed=Math.max(0,need-bank);
    return {uses,hardCont,softCont,nonDebt,need,capacity,k,p,standalone,bank,city,cityNeed,sources,gap,bankDS,cityDS,ds,actualDSCR,
      cashflow:e.beforeReserve-e.reserve-ds,dscr,bankBalloon:bankBalance(bank,f.bankRate,f.bankAmort,f.bankTerm),
      cityBalloon:balloon(f.cityTerm),extendedBalloon:balloon(int(f.cityTerm)+int(f.extension)),
      cityMaturity:int(f.closingYear)+int(f.cityTerm),extendedMaturity:int(f.closingYear)+int(f.cityTerm)+int(f.extension),
      coverageOK:ds===0?e.noi>=0:e.noi/ds+1e-8>=dscr,bankCapOK:bank<=bankCap+eps,cityCapOK:city<=cityCap+eps,
      autoBank:best[0],autoCity:best[1],subsidyPerUnit:r.units?city/r.units:0};
  }
  // Annual, end-of-year schedule from monthly fixed-rate amortization. Closing is year 0.
  // Balloon is separately shown and assumed contractually paid; no future refinance is presumed.
  const horizon=s=>Math.min(60,Math.max(1,int((s.projection||projectionDefaults()).years)));
  function mortgageSchedule(s,f=finance(s)){
    const a=s.finance,p={...projectionDefaults(),...s.projection};
    const bankAmort=Math.max(1,int(a.bankAmort)),bankTerm=Math.max(1,int(a.bankTerm)), cityOriginal=Math.max(1,int(a.cityTerm));
    const cityTerm=cityOriginal+(p.assumeExtension?int(a.extension):0);
    const retainedTerm=int(p.retainedYears),retainedAnnual=n(a.existingDS);
    const defRate=Math.max(0,pct(a.cityRate)-pct(a.cityPaid)),factor=Math.pow(1+defRate/12,12);
    let bankBalanceNow=f.bank,cityBalance=f.city;
    const rows=[];
    for(let year=1;year<=horizon(s);year++){
      const bankOpen=bankBalanceNow,cityOpen=cityBalance;
      let bankPayment=0,bankInterest=0,bankPrincipal=0,bankBalloon=0,cityPaid=0,cityDeferred=0,cityBalloon=0;
      if(bankOpen>1e-7&&year<=Math.min(bankTerm,bankAmort)){
        const beforeBalloon=bankBalance(f.bank,a.bankRate,bankAmort,year);
        bankPrincipal=Math.max(0,bankOpen-beforeBalloon);
        bankPayment=f.bankDS;bankInterest=Math.max(0,bankPayment-bankPrincipal);
        bankBalanceNow=beforeBalloon;
        if(year===bankTerm){bankBalloon=bankBalanceNow;bankBalanceNow=0;}
      }
      if(cityOpen>1e-7&&year<=cityTerm){
        cityPaid=f.city*pct(a.cityPaid);
        cityDeferred=cityOpen*(factor-1);cityBalance=cityOpen+cityDeferred;
        if(year===cityTerm){cityBalloon=cityBalance;cityBalance=0;}
      }
      const retainedDS=retainedTerm===0||year<=retainedTerm?retainedAnnual:0;
      const retainedBalloon=retainedTerm>0&&year===retainedTerm?n(p.retainedBalloon):0;
      const regularDS=bankPayment+cityPaid+retainedDS,balloons=bankBalloon+cityBalloon+retainedBalloon;
      rows.push({year,calendarYear:int(a.closingYear)+year,bankOpen,bankPayment,bankInterest,bankPrincipal,bankBalloon,bankEnd:bankBalanceNow,cityOpen,cityPaid,cityDeferred,cityBalloon,cityEnd:cityBalance,retainedDS,retainedBalloon,regularDS,balloons,totalDebtPayment:regularDS+balloons});
    }
    const total=key=>sum(rows.map(r=>r[key]));
    return {rows,cityTerm,bankTerm,bankInterest:total('bankInterest'),bankPrincipal:total('bankPrincipal'),cityDeferred:total('cityDeferred'),totalBalloons:total('balloons'),closingDebt:f.bank+f.city,remainingBank:bankBalanceNow,remainingCity:cityBalance,firstBalloon:rows.find(r=>r.balloons>0.01)?.year??null};
  }
  const growth=v=>Math.min(100,Math.max(-99,Number.isFinite(Number(v))?Number(v):0))/100;
  function cashflowProjection(s,r=rentRoll(s),e=expenses(s,r),f=finance(s,r,e),m=mortgageSchedule(s,f)){
    const p={...projectionDefaults(),...s.projection},years=horizon(s);
    const cap=capital({...s,assumptions:{...s.assumptions,forecastYears:years}});
    let reserveBalance=n(s.budget?.initialReplacementReserve),cumulative=0;
    const rows=m.rows.map(d=>{
      const i=d.year-1,gross=r.gross*Math.pow(1+growth(p.rentGrowth),i),vacancy=gross*pct(s.assumptions.vacancy),other=r.other*Math.pow(1+growth(p.otherGrowth),i);
      const egi=gross-vacancy+other,opex=e.operating*Math.pow(1+growth(p.expenseGrowth),i),deposit=e.reserve*Math.pow(1+growth(p.reserveGrowth),i);
      const noiBefore=egi-opex,noi=noiBefore-(s.assumptions.managementReserve?deposit:0),dscr=d.regularDS>0?noi/d.regularDS:null;
      const operatingCF=noiBefore-deposit-d.regularDS;
      const capex=cap.forecast[d.year]?.cost||0,reserveOpen=reserveBalance;
      const reserveAvailable=reserveBalance+deposit;
      const reserveDraw=p.includeCapex?Math.min(capex,reserveAvailable):0;
      const unfundedCapex=p.includeCapex?Math.max(0,capex-reserveDraw):0;
      reserveBalance=reserveAvailable-reserveDraw;
      const afterCapex=operatingCF-unfundedCapex,net=afterCapex-d.balloons;
      cumulative+=net;
      return {...d,gross,vacancy,other,egi,opex,deposit,noiBefore,noi,dscr,operatingCF,capex,reserveOpen,reserveDraw,reserveEnd:reserveBalance,unfundedCapex,afterCapex,net,cumulative,belowFloor:dscr!==null&&dscr+1e-8<n(p.coverageFloor)};
    });
    const withDebt=rows.filter(y=>y.dscr!==null),minimum=withDebt.reduce((a,b)=>!a||b.dscr<a.dscr?b:a,null);
    return {rows,minDSCR:minimum?.dscr??null,minDSCRYear:minimum?.year??null,year15:rows[14]??null,
      firstNegativeOperating:rows.find(y=>y.operatingCF<-.01)?.year??null,firstNegativeNet:rows.find(y=>y.net<-.01)?.year??null,firstBelowFloor:rows.find(y=>y.belowFloor)?.year??null,
      cumulative,endingReserve:reserveBalance,totalUnfundedCapex:sum(rows.map(y=>y.unfundedCapex)),totalBalloons:m.totalBalloons};
  }
  function calculate(s){const r=rentRoll(s),e=expenses(s,r),c=capital(s),b=developmentBudget(s,c),f=finance(s,r,e,c),m=mortgageSchedule(s,f),p=cashflowProjection(s,r,e,f,m);return {r,e,c,b,f,m,p};}
  return {n,int,pct,sum,uid,newRow,newBuilding,newComponent,M,demo,rentFor,rentRoll,expenses,capital,debtConstant,bankBalance,budgetDefaults,projectionDefaults,developmentBudget,finance,mortgageSchedule,cashflowProjection,calculate};
});

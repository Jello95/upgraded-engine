const test=require('node:test');const assert=require('node:assert/strict');const U=require('../app/model.js');
const close=(a,b,t=1e-5)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('Demo rent and bedrooms, CPC room count, vacancy and EGI',()=>{
 const s=U.demo(),r=U.rentRoll(s);assert.equal(r.units,78);assert.equal(r.rooms,267);assert.equal(r.monthly,138900);assert.equal(r.gross,1666800);assert.equal(r.vacancy,166680);assert.equal(r.egi,1512120);
});
test('Rent override including zero; group counts and additional building',()=>{
 const s=U.demo();s.buildings=[];const b=U.newBuilding();b.rows=[{...U.newRow(2,3),rent:0},U.newRow(1,2),{...U.newRow(0,1),rent:999}];s.buildings.push(b);const r=U.rentRoll(s);assert.equal(r.units,6);assert.equal(r.rooms,20);assert.equal(r.monthly,4299);
});
test('CPC weighted payroll, utilities, management, and reserve; rate override',()=>{
 const s=U.demo(),r=U.rentRoll(s);s.buildings[0].union=true;s.buildings[0].heat='oil';s.expenses.management={override:8};s.expenses.water={override:0};const e=U.expenses(s,U.rentRoll(s));
 const l=k=>e.lines.find(x=>x.key===k);
 close(l('payroll').annual,54*2310+24*1785);close(l('heat').annual,186*495+81*235);close(l('hotWater').annual,81*160);close(l('management').annual,r.egi*.08);close(l('water').annual,0);close(e.reserve,78*375);close(e.noi,e.beforeReserve-e.reserve);
 s.assumptions.managementReserve=false;close(U.expenses(s).noi,e.beforeReserve);
});
test('Replacement schedule scope, recurrence and excluded item',()=>{
 const s=U.demo();s.assumptions.rehabWindow=1;s.assumptions.capInflation=0;s.components=[{...U.newComponent(),qty:2,unitCost:100,life:10,age:9},{...U.newComponent(),qty:1,unitCost:300,life:10,age:2},{...U.newComponent(),qty:1,unitCost:300,life:10,age:10,include:false}];
 const c=U.capital(s);assert.equal(c.hard,200);assert.equal(c.forecast[0].cost,200);assert.equal(c.forecast[8].cost,300);assert.equal(c.forecast[10].cost,200);assert.equal(c.annualized,50);
});
test('Mortgage constant, zero interest and residual balance',()=>{
 close(U.debtConstant(0,30),1/30);close(U.debtConstant(6,30),0.07194606301833);close(U.bankBalance(100000,0,30,15),50000);close(U.bankBalance(100000,6,30,30),0);
});
test('Auto financing fully funds demo while satisfying combined 1.15 DSCR; extension increases balloon',()=>{
 const {r,e,c,f}=U.calculate(U.demo());assert.ok(f.bank>0&&f.city>0);close(f.sources,f.uses);close(f.actualDSCR,1.15);close(f.bankDS+f.cityDS,e.noi/1.15);assert.equal(f.coverageOK,true);assert.ok(f.extendedBalloon>f.cityBalloon);assert.ok(r.units>0&&c.hard>0);
});
test('No cash-pay city: bank capacity remains NOI constrained',()=>{
 const s=U.demo();s.finance.cityPaid=0;const f=U.calculate(s).f;close(f.bank,f.standalone);close(f.city,f.need-f.bank);close(f.gap,0);
});
test('Positive paid City rate and negative NOI produce explicit unfunded gap',()=>{
 const s=U.demo();s.assumptions.vacancy=100;const f=U.calculate(s).f;close(f.bank,0);close(f.city,0);assert.ok(f.gap>0);assert.equal(f.coverageOK,false);
});
test('Loan caps and retained debt service are enforced in auto mode',()=>{
 const s=U.demo();s.finance.bankLimit=1e6;s.finance.cityLimit=2e6;s.finance.existingDS=200000;const f=U.calculate(s).f;close(f.bank,1e6);close(f.city,2e6);assert.ok(f.gap>0);assert.ok(f.coverageOK);assert.ok(f.bankCapOK&&f.cityCapOK);
});
test('Manual overrides remain visible and flag failure',()=>{
 const s=U.demo();s.finance.mode='manual';s.finance.manualBank=1e7;s.finance.manualCity=2e6;s.finance.bankLimit=1e6;const f=U.calculate(s).f;assert.equal(f.bank,1e7);assert.equal(f.city,2e6);assert.equal(f.coverageOK,false);assert.equal(f.bankCapOK,false);assert.ok(f.gap<0);
});
test('Alternative financing combination: City rate higher than bank constant',()=>{
 const s=U.demo();s.finance.cityPaid=12;s.finance.bankLimit=1000000;const f=U.calculate(s).f;assert.ok(f.bank<=1000000+1e-5);assert.ok(f.city>0);assert.ok(f.gap>0);assert.ok(f.coverageOK);
});
test('Itemized development budget feeds uses, contingency and debt capacity, with no double counting',()=>{
 const s=U.demo(),base=U.calculate(s);
 close(base.b.softCosts,350000);close(base.b.otherCosts,75000);close(base.b.initialReplacement,50000);close(base.f.uses,8729000);close(base.f.gap,0);
 s.budget.uses.push({group:'soft',label:'New design / engineering',amount:100000});
 s.budget.uses.push({group:'other',label:'Additional developer fee',amount:50000});
 s.budget.sources.push({label:'Additional grant',amount:75000});
 const a=U.calculate(s);close(a.f.uses,base.f.uses+155000);close(a.f.nonDebt,base.f.nonDebt+75000);close(a.f.need,base.f.need+80000);close(a.f.sources,a.f.uses);
});
test('Legacy model with no budget or projection preserves previous numbers',()=>{
 const s=U.demo();delete s.budget;delete s.projection;s.finance.softCosts=350000;s.finance.initialReserves=125000;s.finance.otherUses=75000;
 const a=U.calculate(s);close(a.f.uses,8729000);close(a.f.nonDebt,400000);close(a.f.cashflow,72316.59130434785);assert.equal(a.p.rows.length,40);
});
test('Annual mortgage P&I and balances reconcile; bank balloon at term shorter than amortization',()=>{
 const s=U.demo();s.finance.bankTerm=10;s.finance.mode='manual';s.finance.manualBank=1000000;s.finance.manualCity=0;const {f,m}=U.calculate(s);
 const a=m.rows[0],y10=m.rows[9],y11=m.rows[10];
 close(a.bankPayment,f.bankDS);close(a.bankPayment,a.bankInterest+a.bankPrincipal);close(a.bankEnd,a.bankOpen-a.bankPrincipal);
 close(y10.bankBalloon,f.bankBalloon);close(y10.bankEnd,0);close(y11.bankPayment,0);close(y11.bankOpen,0);
 close(m.bankPrincipal+y10.bankBalloon,f.bank);
});
test('City accrued interest and extension are explicit; original and extended balloon match financing',()=>{
 const s=U.demo(),base=U.calculate(s);const y1=base.m.rows[0],y30=base.m.rows[29];
 close(y1.cityPaid,base.f.cityDS);close(y1.cityEnd,y1.cityOpen+y1.cityDeferred);close(y30.cityBalloon,base.f.cityBalloon);close(base.m.rows[30].cityPaid,0);
 s.projection.assumeExtension=true;const ext=U.calculate(s);close(ext.m.rows[29].cityBalloon,0);close(ext.m.rows[39].cityBalloon,ext.f.extendedBalloon);assert.ok(ext.f.extendedBalloon>ext.f.cityBalloon);
});
test('Cash flow year one aligns with closing model and growth assumptions apply from year two',()=>{
 const s=U.demo(),a=U.calculate(s),y1=a.p.rows[0],y2=a.p.rows[1];
 close(y1.noi,a.e.noi);close(y1.dscr,a.f.actualDSCR);close(y1.operatingCF,a.f.cashflow);
 close(y2.gross,y1.gross*1.02);close(y2.opex,y1.opex*1.03);close(y2.deposit,y1.deposit*1.03);
 close(y1.net,y1.operatingCF-y1.balloons-y1.unfundedCapex);assert.equal(a.p.year15.year,15);
 s.assumptions.managementReserve=false;const b=U.calculate(s);close(b.p.rows[0].operatingCF,b.e.beforeReserve-b.e.reserve-b.f.ds);close(b.p.rows[0].operatingCF,b.f.cashflow);
});
test('Reserve usage and uncovered replacements affect actual cash flow; no double count',()=>{
 const s=U.demo();s.components=[{...U.newComponent(),life:10,age:8,qty:1,unitCost:200000,include:true}];s.assumptions.rehabWindow=0;s.assumptions.capInflation=0;s.budget.initialReplacementReserve=100000;s.projection.reserveGrowth=0;s.projection.rentGrowth=0;s.projection.expenseGrowth=0;s.projection.otherGrowth=0;
 const a=U.calculate(s),y1=a.p.rows[0],y2=a.p.rows[1];
 close(y1.reserveEnd,100000+a.e.reserve);close(y2.capex,200000);close(y2.reserveDraw,100000+2*a.e.reserve);close(y2.unfundedCapex,200000-y2.reserveDraw);close(y2.reserveEnd,0);close(y2.net,y2.operatingCF-y2.unfundedCapex-y2.balloons);
 s.projection.includeCapex=false;const b=U.calculate(s).p.rows[1];close(b.reserveDraw,0);close(b.unfundedCapex,0);close(b.net,b.operatingCF-b.balloons);
});
test('A shorter bank and City maturity creates a cash deficit and stops regular debt service afterward',()=>{
 const s=U.demo();s.finance.mode='manual';s.finance.manualBank=3000000;s.finance.manualCity=2000000;s.finance.bankTerm=5;s.finance.cityTerm=5;
 const a=U.calculate(s),y5=a.p.rows[4],y6=a.p.rows[5];assert.ok(y5.balloons>4000000);assert.ok(y5.net<0);close(y5.net,y5.operatingCF-y5.unfundedCapex-y5.balloons);close(y6.regularDS,0);assert.equal(y6.dscr,null);
});
test('Retained maturity and balloon included separately; projection horizon and negative trends honored',()=>{
 const s=U.demo();s.finance.existingDS=30000;s.projection.retainedYears=2;s.projection.retainedBalloon=100000;s.projection.years=3;s.projection.rentGrowth=-5;const a=U.calculate(s);assert.equal(a.p.rows.length,3);close(a.m.rows[0].retainedDS,30000);close(a.m.rows[1].retainedBalloon,100000);close(a.m.rows[2].retainedDS,0);close(a.p.rows[1].gross,a.p.rows[0].gross*.95);
});

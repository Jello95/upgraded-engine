const test=require('node:test');const assert=require('node:assert/strict');const vm=require('vm');const fs=require('fs');const path=require('path');const U=require('../app/model.js');
test('Render all eight views and refresh model outputs without runtime errors',()=>{
 const elements=new Map();
 const selectors=['#projectName','#tabs','#view','#kpis','#saveStatus','#toast','#export','#import','#importFile','#reset','#newModel','#budgetWarning','#cashWarning','#projectionOverview','#mortgageRows','#cashRows','#cashChart'];
 selectors.forEach(s=>elements.set(s,{value:'',innerHTML:'',textContent:'',addEventListener(){},classList:{add(){},remove(){},toggle(){}}}));
 const document={querySelector(s){return elements.get(s)||null},querySelectorAll(){return []},addEventListener(){}};
 const context={UW:U,document,localStorage:{getItem(){return null},setItem(){}},console,Intl,setTimeout,clearTimeout};
 vm.createContext(context);
 const src=fs.readFileSync(path.join(__dirname,'../app/app.js'),'utf8');
 vm.runInContext(src,context);
 for(const [tab,expected] of [['overview','Project overview'],['rent','Rent roll'],['capital','Replacement cost schedule'],['expenses','Operating expenses'],['budget','Development budget'],['finance','Permanent financing'],['mortgage','Mortgage schedule'],['cash','Cash flow & feasibility']]){
   vm.runInContext('tab='+JSON.stringify(tab)+';render()',context);
   assert.ok(elements.get('#view').innerHTML.includes(expected));assert.ok(elements.get('#kpis').innerHTML.includes('1.15×'));
 }
 vm.runInContext('state.buildings=[];state.components=[];state.customExpenses=[];tab="rent";render();tab="capital";render();tab="expenses";render();tab="finance";render()',context);
 assert.ok(elements.get('#view').innerHTML.includes('Permanent financing'));
 assert.ok(elements.get('#mortgageRows').innerHTML.includes('City Capital mortgage'));
 assert.ok(elements.get('#cashRows').innerHTML.includes('Cumulative net'));
 assert.ok(elements.get('#cashChart').innerHTML.includes('Projected annual cash flow'));
 vm.runInContext('const legacy=UW.demo(); delete legacy.budget; delete legacy.projection; legacy.finance.softCosts=350000;legacy.finance.initialReserves=125000;legacy.finance.otherUses=75000; state=validate(legacy);result=UW.calculate(state);',context);
 assert.ok(Math.abs(vm.runInContext('result.f.uses',context)-8729000)<.01);
 assert.equal(vm.runInContext('state.budget.initialReplacementReserve',context),0);
 vm.runInContext('state.projection.rentGrowth=-5;state=validate(JSON.parse(JSON.stringify(state)));',context);
 assert.equal(vm.runInContext('state.projection.rentGrowth',context),-5);
});

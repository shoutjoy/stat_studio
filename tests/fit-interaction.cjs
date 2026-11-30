const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const elements = new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id, {style:{}, classList:{toggle(){}}, setAttribute(){}, addEventListener(){}, getContext(){return {};}, scrollIntoView(){this.scrolled = true;}});
  return elements.get(id);
}
let chart;
const ctx = vm.createContext({document:{getElementById:el, addEventListener(){}},
  Chart:class {constructor(canvas, config){Object.assign(this, config); chart=this;} destroy(){}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1], ctx);
vm.runInContext('const originalRenderProfileSection = renderProfileSection;', ctx);
const result = (model,k,BIC) => ({model,k,BIC,logLik:-100,nParams:12,AIC:220,SABIC:230,ICL:240,entropy:.95,minClassProp:.2,converged:true});
ctx.fixtures = [result('VVI',2,250),result('VVV',1,350),result('VVV',2,300),result('VVV',4,320)];
vm.runInContext(`FIT_RESULTS=fixtures; BEST_RESULT=fixtures[0]; SELECTED_RESULT=BEST_RESULT; FIT_MODEL='VVI';
  let profileRenders=0; renderProfileSection=()=>{profileRenders++;}; renderFitTable(); renderFitChart();`,ctx);
vm.runInContext("selectFitModel('VVV')",ctx);
assert.equal(vm.runInContext('SELECTED_RESULT',ctx),ctx.fixtures[2]);
assert.equal(vm.runInContext('BEST_RESULT',ctx),ctx.fixtures[0]);
assert.match(el('fitTable').innerHTML,/VVV/);
assert.doesNotMatch(el('fitTable').innerHTML,/VVI/);
assert.match(el('fitKSelect').innerHTML,/value="2" selected/);
assert.match(el('fitTable').innerHTML,/onkeydown=/);
vm.runInContext("selectFitResult('VVV',4)",ctx);
assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),4);
assert.match(el('fitKSelect').innerHTML,/value="4" selected/);
const datasetIndex=chart.data.datasets.findIndex(d=>d.label==='VVV');
chart.options.onClick({},[{datasetIndex,index:0}],chart);
assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),1);
vm.runInContext("selectFitResult('VVV',3)",ctx); // Missing fits are never substituted.
assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),1);
vm.runInContext("selectFitModel('VVI')",ctx);
assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),2);
assert.match(el('fitTable').innerHTML,/BEST/);
vm.runInContext("ANALYSIS_RUN={}; selectFitResult('VVV',4)",ctx);
assert.equal(vm.runInContext('SELECTED_RESULT.model',ctx),'VVI');
vm.runInContext('ANALYSIS_RUN=null; showSelectedProfile()',ctx);
assert.equal(el('profileSection').scrolled,true);
assert.equal(el('aiProfileResult').style.display,'none');
assert.equal(vm.runInContext('profileRenders',ctx),4);
vm.runInContext(`
  SELECTED_VARS=['a','b']; DATA=[{a:0,b:1},{a:2,b:3}];
  SELECTED_RESULT=FIT_RESULTS[1];
  SELECTED_RESULT.means=[[10,20]]; SELECTED_RESULT.weights=[1];
  renderProfileCharts=()=>{}; originalRenderProfileSection();
`,ctx);
assert.match(el('bestInfo').innerHTML,/VVV/);
assert.match(el('profileTable').innerHTML,/10.00/);
assert.match(el('profileTable').innerHTML,/20.00/);
assert.doesNotMatch(el('profileTable').innerHTML,/P2/);
console.log('PASS: VVV tabs, k selection, chart selection, keyboard handlers, missing fits, recommendation preservation, analysis guard and profile navigation');

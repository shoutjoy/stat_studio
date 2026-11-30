const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {Worker: NodeWorker} = require('node:worker_threads');
const path = require('node:path');
const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const elements=new Map();
function el(id) {
  if(!elements.has(id)) elements.set(id,{value:'',disabled:false,style:{},textContent:'',classList:{toggle(){}},addEventListener(){},querySelector(){return el(id+'/child')}});
  return elements.get(id);
}
const vars=['a','b','c'].map(value=>({value,checked:true,closest(){return {classList:{toggle(){}}}}}));
const controls=[el('control1'),el('control2'),el('runAnalysisButton'),el('cancelAnalysisButton')]; controls[1].disabled=true;
const document={getElementById:el,addEventListener(){},querySelectorAll(selector){
  if(selector==='#varTable .var-checkbox:checked') return vars.filter(v=>v.checked);
  if(selector==='#modelChecks input:checked') return ['EII','VVI','VVV'].map(value=>({value}));
  if(selector==='#varTable .var-checkbox') return vars;
  return controls;
}};
const blobs=new Map(); let next=0;
class BrowserWorker {
  constructor(url) {
    const source=blobs.get(url).parts.join('');
    this.worker=new NodeWorker(`const {parentPort}=require('node:worker_threads'); globalThis.self={postMessage:x=>parentPort.postMessage(x)}; ${source}; parentPort.on('message',data=>self.onmessage({data}));`,{eval:true});
    this.worker.on('message',data=>this.onmessage?.({data}));
    this.worker.on('error',error=>this.onerror?.(error));
  }
  postMessage(data){this.worker.postMessage(data)}
  terminate(){this.worker.terminate()}
}
const ctx=vm.createContext({document,Worker:BrowserWorker,Float64Array,console,performance,setTimeout,clearTimeout,
  Blob:class {constructor(parts){this.parts=parts}},URL:{createObjectURL(blob){const id=String(++next); blobs.set(id,blob);return id},revokeObjectURL(id){blobs.delete(id)}}});
vm.runInContext(script,ctx);
let seed=1024;
ctx.rows=Array.from({length:160},(_,i)=>{const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296};return {a:r()+i%3,b:r()+i%2,c:r()}});
vm.runInContext('DATA=rows; renderFitTable=()=>{}; renderFitChart=()=>{}; renderProfileSection=()=>{};',ctx);
function settings(maxIter=35){for(const [id,v] of Object.entries({kMin:1,kMax:3,maxIter,tol:1e-6,randomSeed:42}))el(id).value=String(v)}
(async()=>{
  settings();
  await vm.runInContext('runAnalysis()',ctx);
  assert.equal(vm.runInContext('FIT_RESULTS.length',ctx),9);
  assert.equal(vm.runInContext('ANALYSIS_RUN',ctx),null);
  assert.match(el('analysisStatus').textContent,/분석 완료/);
  assert.equal(controls[0].disabled,false);assert.equal(controls[1].disabled,true);
  const workerBIC=vm.runInContext('FIT_RESULTS.map(r=>r.BIC)',ctx);
  ctx.Worker=class {constructor(){throw Error('workers disabled')}};
  settings(); await vm.runInContext('runAnalysis()',ctx);
  assert.deepEqual(vm.runInContext('FIT_RESULTS.map(r=>r.BIC)',ctx),workerBIC);
  for(const workerMode of [false,true]) {
    ctx.Worker=workerMode?BrowserWorker:class {constructor(){throw Error('disabled')}};
    settings(5000);el('tol').value='1e-15';
    const running=vm.runInContext('runAnalysis()',ctx);
    const state=vm.runInContext('ANALYSIS_RUN',ctx);
    await vm.runInContext('runAnalysis()',ctx); // repeated click must not replace active run
    assert.equal(vm.runInContext('ANALYSIS_RUN',ctx),state);
    vm.runInContext('cancelAnalysis()',ctx);await running;
    assert.match(el('analysisStatus').textContent,/중지/);
    assert.equal(vm.runInContext('ANALYSIS_RUN',ctx),null);
    assert.equal(controls[0].disabled,false);assert.equal(controls[1].disabled,true);
  }
  assert.equal(vm.runInContext('numericValue(null)',ctx),null);
  assert.equal(vm.runInContext('numericValue(" ")',ctx),null);
  assert.equal(vm.runInContext('numericValue(Infinity)',ctx),null);
  assert.equal(vm.runInContext('numericValue(0)',ctx),0);
  settings(); el('kMax').value='NaN';await vm.runInContext('runAnalysis()',ctx);
  assert.match(el('analysisStatus').textContent,/확인/);
  settings();
  ctx.addParcelCheckboxes=()=>vars.push(...['scale1_mean','scale2_mean','scale3_mean'].map(value=>({value,checked:false,closest(){return {classList:{toggle(){}}}}})));
  vm.runInContext(`
    renderPreview=()=>{}; renderVariableSelector=()=>addParcelCheckboxes(); renderParcelSection=()=>{};
    updateSelectedCount=()=>{};
    HEADERS=['a','b','c'];
    AUTO_GROUPS=[{name:'scale1',items:['a','b']},{name:'scale2',items:['b','c']},{name:'scale3',items:['a','c']}];
    bulkCreateAutoGroups();
  `,ctx);
  assert.deepEqual(vars.filter(v=>v.checked).map(v=>v.value),['scale1_mean','scale2_mean','scale3_mean']);
  vm.runInContext("onParcelAnalysisToggle({value:'scale3_mean',checked:false}); renderParcelAnalysisSelector()",ctx);
  assert.deepEqual(vars.filter(v=>v.checked).map(v=>v.value),['scale1_mean','scale2_mean']);
  assert.match(el('parcelAnalysisSummary').textContent,/분석 대상 2개/);
  assert.ok(!el('parcelAnalysisChecks').innerHTML.includes('value="a"'));
  await vm.runInContext('runAnalysis()',ctx);
  assert.equal(vm.runInContext('SELECTED_VARS.length',ctx),2);
  assert.equal(vm.runInContext('FIT_RESULTS.length',ctx),9);
  assert.match(el('analysisStatus').textContent,/분석 완료/);
  vm.runInContext('setAnalysisVariables([]); renderParcelAnalysisSelector()',ctx);
  await vm.runInContext('runAnalysis()',ctx);
  assert.match(el('analysisStatus').textContent,/2개 이상/);
  vm.runInContext('selectParcelVars()',ctx);
  assert.equal(vars.filter(v=>v.checked).length,3);
  vm.runInContext("PARCEL_SELECTED=new Set(['a','scale3_mean']); addSelectedItemsToAnalysis(); renderParcelAnalysisSelector()",ctx);
  assert.deepEqual(vars.filter(v=>v.checked).map(v=>v.value),['a','scale1_mean','scale2_mean','scale3_mean']);
  assert.match(el('parcelAnalysisChecks').innerHTML,/value="a"/);
  vm.runInContext('addSelectedItemsToAnalysis()',ctx);
  assert.equal(vars.filter(v=>v.checked).length,4);
  vm.runInContext("onParcelAnalysisToggle({value:'a',checked:false}); renderParcelAnalysisSelector()",ctx);
  assert.equal(vars.find(v=>v.value==='a').checked,false);
  assert.match(el('parcelAnalysisChecks').innerHTML,/value="a"/);
  vm.runInContext('PARCEL_SELECTED.clear(); addSelectedItemsToAnalysis()',ctx);
  assert.match(el('analysisAddStatus').textContent,/먼저 선택/);
  console.log('PASS: upper-list add, retained selections, deduplication, deselection and empty-selection handling; parcel creation → parcel-only selection → nine-model analysis; generated worker source, nine-model execution, fallback parity, cancel in both modes, duplicate-run guard, control restoration, missing values, invalid settings');
})().catch(error=>{console.error(error);process.exitCode=1});

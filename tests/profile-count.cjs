const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const elements=new Map();
function el(id){if(!elements.has(id))elements.set(id,{value:'',style:{},disabled:false,addEventListener(){}});return elements.get(id);}
const controls=[el('fitKSelect'),el('profileKSelect'),el('previouslyDisabled')];controls[2].disabled=true;
const ctx=vm.createContext({console,setTimeout,document:{getElementById:el,addEventListener(){},querySelectorAll(){return controls;}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
el('maxIter').value='100';el('tol').value='0.000001';el('randomSeed').value='42';
vm.runInContext(`renderFitTable=()=>{document.getElementById('fitKSelect').innerHTML=profileCountOptions(FIT_MODEL)};
renderProfileSection=()=>renderProfileControls();renderFitChart=()=>{};
SELECTED_VARS=['a','b'];DATA=Array.from({length:60},(_,i)=>({a:Math.sin(i)+i%3*4,b:Math.cos(i)+i%3*3}));
createAnalysisWorker=()=>{throw new Error('fallback')};`,ctx);
async function main(){
  await vm.runInContext(`(async()=>{RNG=mulberry32(42);const r=await runEM(DATA.map(r=>[r.a,r.b]),2,'EII',100,0.000001);FIT_RESULTS=[r];BEST_RESULT=SELECTED_RESULT=r;FIT_MODEL='EII';})()`,ctx);
  assert.equal((vm.runInContext("profileCountOptions('EII')",ctx).match(/<option/g)||[]).length,10);
  assert.match(vm.runInContext("profileCountOptions('EII')",ctx),/k = 3개 유형 \(추가 계산\)/);
  await vm.runInContext('selectProfileCount(3)',ctx);
  assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),3);
  assert.equal(vm.runInContext('FIT_RESULTS.length',ctx),2);
  assert.match(el('profileKSelect').innerHTML,/value="3" selected/);
  assert.equal(el('fitKSelect').innerHTML,el('profileKSelect').innerHTML);
  assert.equal(controls[0].disabled,false);assert.equal(controls[2].disabled,true);
  assert.equal(vm.runInContext('ANALYSIS_RUN',ctx),null);
  await vm.runInContext('selectProfileCount(2)',ctx);
  assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),2);
  assert.equal(vm.runInContext('FIT_RESULTS.length',ctx),2);
  // Exercise asynchronous worker success and failure without changing the existing selection on failure.
  vm.runInContext(`createAnalysisWorker=()=>({postMessage(){this.onmessage({data:{type:'result',result:{...FIT_RESULTS[0],k:4}}});this.onmessage({data:{type:'done'}})},terminate(){}})`,ctx);
  await vm.runInContext('selectProfileCount(4)',ctx);
  assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),4);
  vm.runInContext(`createAnalysisWorker=()=>({postMessage(){this.onmessage({data:{type:'failure',message:'test failure'}})},terminate(){}})`,ctx);
  await vm.runInContext('selectProfileCount(5)',ctx);
  assert.equal(vm.runInContext('SELECTED_RESULT.k',ctx),4);
  assert.match(el('profileCountStatus').textContent,/test failure/);
  assert.match(el('profileKSelect').innerHTML,/value="4" selected/);
  assert.equal(vm.runInContext('ANALYSIS_RUN',ctx),null);
  assert.equal(controls[0].disabled,false);
  console.log('PASS: 1–10 options, real additional EM fit, synchronized selection, cached fits, worker success/failure, control restoration');
}
main().catch(e=>{console.error(e);process.exitCode=1});

const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const nodes=new Map(),timers=new Map();let now=0,nextTimer=0,pending=[];
const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'',style:{},textContent:'',innerHTML:'',classList:{toggle(){}},setAttribute(){},addEventListener(){},querySelectorAll(){return []}});return nodes.get(id);};
const ctx=vm.createContext({console,AbortController,Date:{now:()=>now},setTimeout,clearTimeout,
  setInterval(fn){const id=++nextTimer;timers.set(id,fn);return id},clearInterval(id){timers.delete(id)},
  document:{getElementById:el,addEventListener(){},querySelectorAll(){return []}},
  aiRequest(prompt,options){return new Promise(resolve=>pending.push({prompt,signal:options.signal,resolve}))}});
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>\s*([\s\S]*?)<\/script>/)[1];
vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
run(`callAI=(prompt,options)=>aiRequest(prompt,options);switchAITab=()=>{};showToast=()=>{};
displayAIResult=(id,text)=>{document.getElementById(id+'-source').textContent=text;document.getElementById(id+'-preview').textContent=text;};
DATA=[{a:1,b:2},{a:3,b:4}];SELECTED_VARS=['a','b'];
SELECTED_RESULT={k:2,model:'EII',BIC:10,AIC:8,SABIC:9,ICL:11,entropy:.9,minClassProp:.4,weights:[.4,.6],means:[[1,2],[3,4]]};FIT_RESULTS=[SELECTED_RESULT];
COVARIATE_RESULT={rows:[{B:.2,se:.1,p:.045,OR:1.22}],prepared:{}};`);
el('generalCovariateReport-source').textContent='APA 공변량 결과';
async function main(){
  for(const [expression,id] of [
    ["generateAIAnalysis('covarianceBIC')",'aiCovarianceBICResult'],
    ["generateAIAnalysis('fit')",'aiFitResult'],["generateAIAnalysis('fitAPA')",'aiFitResult'],
    ["generateAIAnalysis('profile')",'aiProfileResult'],["generateAIAnalysis('profileAPA')",'aiProfileResult'],
    ['generateCovariateAIReport()','aiCovariateResult'],['generateRCode()','rCodeResult']
  ]){
    const promise=run(expression),request=pending.at(-1);
    assert.equal(el(id+'-progress-bar').value,15);assert.equal(el(id+'-progress-stop').disabled,false);
    now+=60000;for(const tick of timers.values())tick();
    assert.ok(el(id+'-progress-bar').value>15&&el(id+'-progress-bar').value<100);
    now+=10000000;for(const tick of timers.values())tick();assert.equal(el(id+'-progress-bar').value,90);
    el(id+'-progress-stop').onclick();await promise;
    assert.equal(request.signal.aborted,true);assert.match(el(id+'-progress-label').textContent,/중지됨/);
    assert.equal(el(id+'-progress-stop').disabled,true);assert.equal(timers.size,0);
    const stopped=el(id+'-preview').textContent;request.resolve('late cancelled output');await Promise.resolve();
    assert.equal(el(id+'-preview').textContent,stopped);
    const retry=run(expression);pending.at(-1).resolve('valid report');await retry;
    assert.equal(el(id+'-progress-bar').value,100);assert.match(el(id+'-progress-label').textContent,/완료/);assert.equal(timers.size,0);
  }
  const old=run("generateAIAnalysis('fit')"),oldRequest=pending.at(-1),fresh=run("generateAIAnalysis('fitAPA')"),newRequest=pending.at(-1);
  assert.equal(oldRequest.signal.aborted,true);oldRequest.resolve('old');newRequest.resolve('new');await Promise.all([old,fresh]);
  assert.equal(el('aiFitResult-source').textContent,'new');
  const bic=run("generateAIAnalysis('covarianceBIC')"),bicRequest=pending.at(-1);
  assert.match(bicRequest.prompt,/研究|研究者|연구자 설정 k=2/);
  assert.match(bicRequest.prompt,/프로파일 수별 가장 적절한 공분산 구조/);
  run('SELECTED_RESULT={...SELECTED_RESULT,k:3}');bicRequest.resolve('stale BIC analysis');await bic;
  assert.notEqual(el('aiCovarianceBICResult-source').textContent,'stale BIC analysis');
  run("callAI=async()=>{throw new Error('provider offline')}");await run("generateAIAnalysis('profileAPA')");
  assert.match(el('aiProfileResult-progress-label').textContent,/생성 실패/);assert.equal(timers.size,0);
  assert.equal(run('AI_GENERATION_JOBS.size'),0);
  console.log('PASS: all six AI actions show estimated % and 100% only on success; cancellation aborts signal immediately, ignores late output, clears timers and permits retry; replacement and provider errors');
}
main().catch(error=>{console.error(error);process.exitCode=1});

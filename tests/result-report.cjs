const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const nodes=new Map(), callbacks={}, timers=[];let observer, draws=0;
function element(id){
  if(!nodes.has(id))nodes.set(id,{value:'',style:{},hidden:false,textContent:'',innerHTML:'',attrs:{},
    setAttribute(k,v){this.attrs[k]=v},focus(){this.focused=true},querySelectorAll(){return []},addEventListener(){},attachShadow(){return this.shadowRoot={innerHTML:''}}});
  return nodes.get(id);
}
const drawing=new Proxy({},{get:()=>()=>{draws++},set:()=>true});
const ctx=vm.createContext({console,Blob,Date,clearTimeout(){},setTimeout(fn){timers.push(fn)},
  DOMParser:class{parseFromString(html){return {querySelector:()=>({textContent:''}),body:{innerHTML:html}}}},
  MutationObserver:class{constructor(fn){observer=fn}observe(){}},
  document:{getElementById:element,querySelector:()=>element('main'),querySelectorAll:()=>[],
    addEventListener(name,fn){callbacks[name]=fn},createElement:()=>({getContext:()=>drawing,toDataURL:()=>'data:image/png;base64,iVBORw0KGgo='})}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=code=>vm.runInContext(code,ctx);
const symmetric=run('reportDistributionShape([1,2,3,4,5])');
assert.ok(Math.abs(symmetric.skewness)<1e-12);assert.ok(Math.abs(symmetric.kurtosis+1.2)<1e-12);
const asymmetric=run('reportDistributionShape([1,1,2,4])');
assert.ok(Math.abs(asymmetric.skewness-Math.sqrt(2))<1e-12);assert.ok(Math.abs(asymmetric.kurtosis-1.5)<1e-12);
for(const values of ['[]','[1]','[1,2]','[2,2,2,2]']){
  const shape=run('reportDistributionShape('+values+')');assert.equal(shape.skewness,null);assert.equal(shape.kurtosis,null);
}
assert.equal(run('reportDistributionShape([1,2,3]).kurtosis'),null);
run(`DATA=[{x:1},{x:1},{x:2},{x:4},{x:null}];COLUMN_INFO.x=analyzeColumn('x');renderSelectedStats(['x']);`);
assert.match(element('selectedStatsTable').innerHTML,/<th>왜도<\/th><th>첨도 \(초과\)<\/th>/);
assert.match(element('selectedStatsTable').innerHTML,/<td>1\.41<\/td>\s*<td>1\.50<\/td>/);
run(`DATA=[{x:2},{x:2},{x:2},{x:2}];COLUMN_INFO.x=analyzeColumn('x');renderSelectedStats(['x']);`);
assert.doesNotMatch(element('selectedStatsTable').innerHTML,/NaN|Infinity/);
run('DATA=[];COLUMN_INFO={}');
// DOMParser/Markdown rendering are browser responsibilities, kept explicit here.
run(`safeReportMarkdown=md=>'<article>'+escapeHtml(md)+'</article>';
  getSelectedVars=()=>SELECTED_VARS.slice(); downloadBlob=(blob,name)=>{savedBlob=blob;savedName=name;};`);
element('projectName').value='연구 <script>alert(1)</script>';
for(const [id,value] of Object.entries({kMin:'1',kMax:'3',maxIter:'500',tol:'.000001',randomSeed:'42'}))element(id).value=value;
let report=run('buildResultReport()');
assert.match(report.md,/현재 데이터: \*\*0행 × 0열\*\*/);
assert.doesNotMatch(report.md,/부록 · 현재 전체 데이터/);
assert.match(report.html,/<!DOCTYPE html>/);assert.doesNotMatch(report.html,/<script>/);
run(`HEADERS=['x','y'];DATA=[{x:1,y:2},{x:3,y:4},{x:null,y:6}];SELECTED_VARS=['x','y'];
  SELECTED_RESULT={model:'EII',k:2,BIC:10,AIC:9,SABIC:8,ICL:11,entropy:.9,minClassProp:.5,weights:[.5,.5],means:[[1,2],[3,4]],covs:[[[1,0],[0,1]],[[1,0],[0,1]]],converged:true};
  FIT_RESULTS=[SELECTED_RESULT];RESULT_REPORT_SNAPSHOT=resultReportInputSnapshot();
  renderGeneralFitReport();renderGeneralProfileReport();`);
element('aiFitResult-source').textContent='最新 AI 해석';element('aiFitResult').style.display='block';
report=run('buildResultReport()');
assert.match(report.md,/전체 모형 적합도/);assert.match(report.md,/프로파일별 평균표/);
assert.match(report.md,/最新 AI 해석/);assert.doesNotMatch(report.md,/부록 · 현재 전체 데이터|\| 3 \|  \| 6 \|/);
assert.ok(report.md.includes('| 표본 SD | 왜도 | 첨도 (초과) |'));
assert.ok(report.md.includes('| y | 3 | 0 | 4.000 | 2.000 | 0.000 | — |'));
assert.equal((report.md.match(/!\[.*?\]\[lpa-report-figure-\d+\]/g)||[]).length,3);
assert.equal((report.md.match(/\[lpa-report-figure-\d+\]: data:image\/png;base64,/g)||[]).length,3);
assert.ok(draws>20,'graphs actually draw into the canvas');
assert.match(report.md,/\| x \| 2 \| 1 \| 2.000 \| 1.414 \|/);
run('COVARIATE_RESULT={};');
element('generalCovariateReport-source').textContent='APA 공변량 일반 보고서';
element('aiCovariateResult-source').textContent='APA 공변량 AI 해석';element('aiCovariateResult').style.display='block';
report=run('buildResultReport()');
assert.match(report.md,/APA 공변량 일반 보고서/);assert.match(report.md,/APA 공변량 AI 해석/);
run('COVARIATE_RESULT=null;');element('aiCovariateResult').style.display='none';
run(`COVARIATE_SLOTS=['gender','age'].map((name,i)=>({title:'개별 · '+name,ai:'저장된 AI '+name,result:{
  model:'EII',k:2,reference:0,iterations:4,convergedLPA:true,
  prepared:{n:3,lpaExcluded:0,covExcluded:0,classes:[0,1],terms:[{name:'절편'},{name,kind:i?'continuous':'categorical',reference:'기준'}]},
  rows:[{profile:'P2 / P1',variable:name,level:i?'1단위 증가':'비교',reference:'기준',B:.5,se:.2,z:2.5,p:.012,OR:1.65,lower:1.1,upper:2.3}]
}}));`);
report=run('buildResultReport()');
assert.match(report.md,/## 5\. 공변량 분석/);
for(const name of ['gender','age']){
  assert.ok(report.md.includes('개별 · '+name));assert.ok(report.md.includes('저장된 AI '+name));
}
assert.match(report.md,/회귀계수와 오즈비/);
assert.ok(report.md.indexOf('## 5. 공변량 분석')<report.md.indexOf('data:image/'),'covariate text comes before embedded image payloads');
run('REPORT_TEST_SLOTS=COVARIATE_SLOTS');
assert.equal(run('COVARIATE_RESULT'),null,'report includes saved slots without changing the active analysis');
run('COVARIATE_SLOTS=[]');
run(`DATA[0].x=100;`);report=run('buildResultReport()');
assert.match(report.md,/분석 갱신 필요/);
assert.doesNotMatch(report.md,/data:image\/png/);assert.doesNotMatch(report.md,/最新 AI 해석/);
assert.doesNotMatch(report.md,/부록 · 현재 전체 데이터|\| 1 \| 100 \| 2 \|/);
run('RESULT_REPORT_SNAPSHOT=resultReportInputSnapshot()');
element('aiFitResult').style.display='none';report=run('buildResultReport()');assert.doesNotMatch(report.md,/最新 AI 해석/);
run(`switchInputTab('report')`);
assert.equal(element('reportTab').attrs['aria-selected'],'true');assert.equal(element('dataInputSection').hidden,true);
for(const id of ['variableSection','parcelSection','analysisSettings','fitSection','profileSection','covariateSection'])assert.equal(element(id).hidden,true);
assert.match(element('resultReportFrame').shadowRoot.innerHTML,/전체 모형 적합도/);
run(`handleInputTabKey({key:'ArrowLeft',target:{id:'reportTab'},preventDefault(){}})`);
assert.equal(element('projectTab').attrs['aria-selected'],'true');
for(const id of ['variableSection','parcelSection','analysisSettings','fitSection','profileSection','covariateSection'])assert.equal(element(id).hidden,false);
run(`switchInputTab('data')`);
for(const id of ['variableSection','parcelSection','analysisSettings','fitSection','profileSection','covariateSection'])assert.equal(element(id).hidden,true);
run(`initializeFrequencyTab=()=>{frequencyOpened=true};handleInputTabKey({key:'End',target:{id:'dataTab'},preventDefault(){}})`);
assert.equal(element('frequencyTab').attrs['aria-selected'],'true');assert.equal(run('frequencyOpened'),true);
run(`handleInputTabKey({key:'Home',target:{id:'frequencyTab'},preventDefault(){}})`);
assert.equal(element('dataTab').attrs['aria-selected'],'true');
run(`switchInputTab('report')`);
run('initializeResultReport()');
const before=timers.length;
observer([{target:{closest:()=>true}}]);assert.equal(timers.length,before,'own report updates do not loop');
observer([{target:{closest:()=>false}}]);assert.equal(timers.length,before+1);
element('projectName').value='변경된 제목';timers.at(-1)();assert.match(element('resultReportFrame').shadowRoot.innerHTML,/변경된 제목/);
element('resultReportSection').hidden=true;observer([{target:{closest:()=>false}}]);assert.equal(timers.length,before+1,'hidden tab refresh deferred until opening');
(async()=>{
  run('COVARIATE_SLOTS=REPORT_TEST_SLOTS');
  for(const format of ['html','md']){
    run(`downloadResultReport('${format}')`);
    const blob=run('savedBlob'),name=run('savedName'),text=await blob.text();
    assert.ok(name.endsWith('.'+format));assert.match(text,/변경된 제목/);assert.match(text,/data:image\/png;base64,/);
    assert.doesNotMatch(text,/부록 · 현재 전체 데이터|\| 1 \| 100 \| 2 \|/);
    assert.match(text,/5\. 공변량 분석/);
    assert.ok(text.includes('왜도')&&text.includes('첨도 (초과)'));
    for(const name of ['gender','age'])assert.ok(text.includes('개별 · '+name));
    if(format==='md')assert.ok(text.indexOf('## 5. 공변량 분석')<text.indexOf('data:image/'));
    assert.match(blob.type,format==='md'?/text\/markdown/:/text\/html/);
  }
  console.log('PASS: full report data/statistics/results/AI, embedded PNGs, stale-result protection, tab keyboard navigation, live refresh without loops and HTML/Markdown downloads (browser rendering not exercised)');
})().catch(error=>{console.error(error);process.exitCode=1});

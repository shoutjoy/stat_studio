const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=path.join(root,'temp','analysis-results-browser');
fs.mkdirSync(out,{recursive:true});
// Use the current application script and real DOM. Only the external chart library
// is substituted, so this check also works without access to CDN services.
const source=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<script src="[^"]+"><\/script>/g,'').replace(/<link[^>]+>/g,'');
const script=`
document.addEventListener('DOMContentLoaded',async()=>{
  const checks=[];
  const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
  try {
    window.Chart=class{constructor(canvas,config){Object.assign(this,config)}destroy(){}resize(){}};
    // Real EM via the main-thread fallback; no result/report renderer is mocked.
    createAnalysisWorker=()=>{throw Error('offline fallback test');};
    const data=[['x','y','unused'],...Array.from({length:60},(_,i)=>
      [Math.sin(i)+i%2*4,Math.cos(i)+i%2*3,i===5?null:'group'])];
    data[3][0]=null;data[7][1]=' ';data[11][0]='NA';data[14][1]='N/A';data[19][0]=Infinity;
    processRawData(data);setAnalysisVariables(['x','y']);
    check(DATA.length===55,'all invalid numeric indicators excluded; unrelated missing value retained');
    check(DATA.some(row=>row._sheetRow===7),'missing value outside selected indicators retains row');
    toggleMissingRows();check(DATA.length===60,'include missing rows in source data');
    document.getElementById('kMin').value='1';document.getElementById('kMax').value='2';
    document.getElementById('maxIter').value='30';
    document.querySelectorAll('#modelChecks input').forEach(box=>box.checked=['EII','VVI'].includes(box.value));
    check(typeof renderGeneralCovarianceBICReport==='function','BIC report function exists in loaded application');
    await runAnalysis();
    check(FIT_RESULTS.length===4,'four real EM fits completed');
    check(FIT_RESULTS.every(r=>r.responsibilities.length===55),'same complete cases in all model fits');
    check(document.getElementById('analysisStatus').textContent.includes('분석 완료'),'analysis succeeds with missing rows');
    check(document.getElementById('analysisStatus').textContent.includes('5행 제외'),'excluded rows disclosed');
    check(document.getElementById('covarianceBICTable').rows.length===3,'BIC table rendered');
    check(document.getElementById('fitTable').rows.length===3,'fit table rendered');
    check(document.getElementById('profileTable').rows.length>1,'profile table rendered');
    check(document.getElementById('generalCovarianceBICReport-source').textContent.includes('전체 탐색 결과'),'BIC explanation rendered');
    check(!document.getElementById('analysisStatus').textContent.includes('표시 실패'),'all real result renderers complete');
    const bic=FIT_RESULTS.map(r=>r.BIC);
    toggleMissingRows();await runAnalysis();
    check(JSON.stringify(FIT_RESULTS.map(r=>r.BIC))===JSON.stringify(bic),'include/exclude modes give identical fits');
    selectFitResult('VVI',2);
    check(SELECTED_RESULT.model==='VVI'&&SELECTED_RESULT.k===2,'selection updates report without missing function error');
    check(computeRawAndStdMeans().N===55,'profile standardization uses fitting sample');
    const report=buildResultReport();
    check(report.md.includes('전체 탐색 결과'),'complete report contains BIC explanation');
    // Reproduce the reported missing-function error after fitting. Other result
    // sections and all calculated models must remain accessible.
    const original=renderGeneralCovarianceBICReport;
    renderGeneralCovarianceBICReport=undefined;
    await runAnalysis();
    check(FIT_RESULTS.length===4,'render error preserves fitted models');
    check(document.getElementById('analysisStatus').textContent.includes('계산 결과는 유지'),'render failure distinguished from fit failure');
    check(document.getElementById('profileTable').rows.length>1,'profile still renders when BIC explanation fails');
    navigateToSection('profileSection');
    check(getComputedStyle(document.getElementById('profileSection')).display!=='none','profile remains accessible');
    check(ANALYSIS_RUN===null&&!document.getElementById('runAnalysisButton').disabled,'controls restored after display failure');
    renderGeneralCovarianceBICReport=original;
    await runAnalysis();
    check(!document.getElementById('analysisStatus').textContent.includes('표시 실패'),'subsequent run recovers');
    document.documentElement.setAttribute('data-analysis-check',JSON.stringify({passed:true,checks}));
  } catch(error) {document.documentElement.setAttribute('data-analysis-check',JSON.stringify({passed:false,error:error.stack,checks}));}
});`;
const file=path.join(out,'fixture.html'),end=source.lastIndexOf('</body>');
fs.writeFileSync(file,source.slice(0,end)+'<script>'+script+'</script>'+source.slice(end));
const result=spawnSync(process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
  '--headless','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--user-data-dir='+path.join(out,'profile-'+Date.now()),'--virtual-time-budget=20000','--dump-dom',pathToFileURL(file).href
],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:40000,windowsHide:true});
if(result.error)throw result.error;
assert.equal(result.status,0,result.stderr);
const match=result.stdout.match(/data-analysis-check="([^"]+)"/);
assert.ok(match,'Browser did not finish checks: '+result.stderr.slice(-1000));
const report=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
assert.equal(report.passed,true,JSON.stringify(report,null,2));
console.log('PASS: Chrome import → missing-row handling → real EM → real result/report rendering, parity, error isolation and recovery ('+report.checks.length+' checks; Chart library stubbed)');

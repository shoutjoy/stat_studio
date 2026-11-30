const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const current = fs.readFileSync(path.join(root,'index.html'),'utf8');
const baseline = fs.readFileSync(path.join(root,'temp/deepseek_html_20261130_44759b_V3.before-optimization.html'),'utf8');
function engine(html) {
  const source = html.slice(html.indexOf('function mulberry32('),html.indexOf("document.getElementById('fileInput').addEventListener"));
  const ctx = vm.createContext({Float64Array});
  vm.runInContext(source,ctx);
  return {ctx, fit: (X,k,model,iterations=45,tol=1e-6) => {
    ctx.X=X; ctx.k=k; ctx.model=model; ctx.iterations=iterations; ctx.tol=tol;
    return vm.runInContext('RNG=mulberry32(42); runEM(X,k,model,iterations,tol)',ctx);
  }};
}
function sample(n,p) {
  let seed=79231;
  const rand=()=> {seed=(Math.imul(seed,1664525)+1013904223)|0; return ((seed>>>0)+1)/4294967297};
  return Array.from({length:n},(_,i)=>Array.from({length:p},(_,a)=>Math.sin(i*0.17+a)*0.3+Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand())+(i%3)*1.6));
}
(async()=>{
  new vm.Script(current.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
  const old=engine(baseline), now=engine(current), X=sample(180,6);
  const comparisons=[];
  for(const model of ['EII','VII','EEI','VEI','EVI','VVI','EEE','VVV']) {
    const before=await old.fit(X,3,model), after=await now.fit(X,3,model);
    assert.ok(Math.abs(before.logLik-after.logLik)<1e-6, `${model} logLik drift ${before.logLik-after.logLik}`);
    assert.ok(Math.abs(before.BIC-after.BIC)<2e-6, `${model} BIC drift`);
    let maxError=0;
    for(let i=0;i<X.length;i++) for(let j=0;j<3;j++) maxError=Math.max(maxError,Math.abs(before.responsibilities[i][j]-after.responsibilities[i][j]));
    assert.ok(maxError<1e-6, `${model} responsibilities drift ${maxError}`);
    comparisons.push({model,logLikError:Math.abs(before.logLik-after.logLik),posteriorError:maxError});
  }
  const single=await now.fit(X,1,'EEE',50); assert.equal(single.entropy,1); assert.ok(single.converged);
  const limited=await now.fit(X,3,'VVV',1); assert.equal(limited.converged,false); assert.equal(limited.iterations,1);
  const singular=X.map(r=>[r[0],r[1],(r[0]+r[1])/2]);
  // Exact duplicate dimensions reliably exercise the non-positive definite guard.
  await assert.rejects(now.fit(X.map(r=>[r[0],r[0]]),2,'VVV',40),/공분산/);
  const large=sample(400,12), benchmarks=[];
  for(const model of ['VVI','VVV']) {
    let t=performance.now(); await old.fit(large,3,model,35,1e-10); const beforeMs=performance.now()-t;
    t=performance.now(); await now.fit(large,3,model,35,1e-10); const afterMs=performance.now()-t;
    benchmarks.push({model,beforeMs:Math.round(beforeMs),afterMs:Math.round(afterMs),speedup: +(beforeMs/afterMs).toFixed(1)});
  }
  console.log(JSON.stringify({comparisons,benchmarks},null,2));
})().catch(err=>{console.error(err);process.exitCode=1});

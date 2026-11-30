const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),nodes=new Map();
const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'',style:{},innerHTML:'',textContent:'',classList:{toggle(){}},setAttribute(){},addEventListener(){}});return nodes.get(id);};
const ctx=vm.createContext({console,Blob,TextEncoder,btoa,document:{getElementById:el,addEventListener(){}}});
vm.runInContext(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=s=>vm.runInContext(s,ctx);
const rows=[],labels=[];
for(let i=0;i<20;i++)for(let sex=0;sex<2;sex++){
  const x=i/5-1.9,exp=[1,Math.exp(.2+.65*x+.4*sex),Math.exp(-.15-.45*x-.2*sex)],sum=exp.reduce((a,b)=>a+b,0);
  exp.forEach((v,c)=>{for(let t=0;t<Math.round(60*v/sum);t++){rows.push({a:c*1.2+x*.03,b:c*.4+sex*.1+(i%3)*.1,x,sex});labels.push(c);}});
}
ctx.rows=rows;ctx.labels=labels;
run(`DATA=rows;HEADERS=['a','b','x','sex'];SELECTED_VARS=['a','b'];SELECTED_RESULT={model:'EII',k:3,responsibilities:labels.map(c=>[0,1,2].map(j=>j===c?1:0))};
renderCovariateSection();COVARIATE_SETTINGS.forEach(s=>s.selected=true);runCategoricalCovariates();`);
assert.match(el('covariateStatus').textContent,/분석 완료/);
assert.equal(run('COVARIATE_RESULT.prepared.terms.length'),3,'one slope per continuous covariate');
assert.equal(run('COVARIATE_RESULT.rows.length'),6);
assert.match(el('generalCovariateReport-source').textContent,/x가 1단위 증가/);
assert.equal(el('covariateFigures').style.display,'block');
for(const name of ['Profile','Size','Prediction','Forest']){
  const svg=run(`COVARIATE_FIGURE_DATA.${name}`);
  assert.match(svg,/<svg /);assert.match(svg,/fill="white"/);assert.doesNotMatch(svg,/NaN|undefined|="Infinity/);
}
const data=run('buildCovariateFigureData(COVARIATE_RESULT,0)');
assert.equal(data.predictions.length,41);assert.equal(data.continuous,true);
assert.equal(data.sizes.reduce((a,b)=>a+b,0),rows.length);
for(const point of data.predictions){assert.ok(Math.abs(point.probabilities.reduce((a,b)=>a+b,0)-1)<1e-12);assert.ok(point.probabilities.every(p=>p>0&&p<1));}
assert.ok(data.predictions.at(-1).probabilities[1]>data.predictions[0].probabilities[1]);
const categorical=run('buildCovariateFigureData(COVARIATE_RESULT,1)');
assert.equal(categorical.continuous,false);assert.equal(categorical.predictions.length,2);
// Independent R check: continuous slopes/SE in original units and empirical marginal probabilities.
const csv=path.join(root,'temp','covariate-figures-check.csv'),script=path.join(root,'temp','covariate-figures-check.R');
fs.writeFileSync(csv,['x,sex,profile',...rows.map((r,i)=>[r.x,r.sex,labels[i]].join(','))].join('\n'));
fs.writeFileSync(script,`d <- read.csv(commandArgs(TRUE)[1])
d$sex <- factor(d$sex); d$profile <- factor(d$profile)
m <- nnet::multinom(profile ~ x + sex,d,Hess=TRUE,trace=FALSE,maxit=1000,reltol=1e-13)
s <- summary(m)
cat(paste(c(as.vector(t(s$coefficients)),as.vector(t(s$standard.errors))),collapse=","),"\\n")
for(x in seq(min(d$x),max(d$x),length.out=41)) {
  a <- d; a$x <- x
  cat(paste(colMeans(predict(m,a,type="probs")),collapse=","),"\\n")
}
`);
const output=execFileSync(process.env.RSCRIPT||'C:/Program Files/R/R-4.3.2/bin/Rscript.exe',[script,csv],{encoding:'utf8'}).trim().split(/\r?\n/).map(line=>line.trim().split(',').map(Number));
const reported=run('COVARIATE_RESULT.rows'),actual=[...reported.map(r=>r.B),...reported.map(r=>r.se)];
actual.forEach((v,i)=>assert.ok(Math.abs(v-output[0][i])<2e-5,`coefficient/SE ${i}: ${v} vs ${output[0][i]}`));
data.predictions.forEach((point,i)=>point.probabilities.forEach((p,j)=>assert.ok(Math.abs(p-output[i+1][j])<2e-6,`prediction ${i}/${j}`)));
// Reference changes preserve probabilities in actual P1/P2/P3 order.
ctx.firstPredictions=data.predictions;
el('covariateProfileRef').value='2';run('runCategoricalCovariates()');
const changed=run('buildCovariateFigureData(COVARIATE_RESULT,0)');
changed.predictions.forEach((point,i)=>point.probabilities.forEach((p,j)=>assert.ok(Math.abs(p-data.predictions[i].probabilities[j])<1e-7)));
assert.match(run('covariateForestSVG(COVARIATE_RESULT,"x")'),/1단위 증가/);
const urls=run('covariateFigureURLs()');assert.equal(urls.length,4);assert.ok(urls.every(([,url])=>url.startsWith('data:image/svg+xml;base64,')));
const outputDir=path.join(root,'temp','covariate-figures');fs.mkdirSync(outputDir,{recursive:true});
const figures=run('COVARIATE_FIGURE_DATA');
for(const [name,svg] of Object.entries(figures))fs.writeFileSync(path.join(outputDir,name+'.svg'),svg);
fs.writeFileSync(path.join(outputDir,'preview.html'),'<!doctype html><html><meta charset="utf-8"><body style="margin:0;padding:20px;background:#edf0f5;display:grid;grid-template-columns:1fr 1fr;gap:18px">'+Object.values(figures).map(svg=>'<div style="background:white;padding:10px;border-radius:12px;min-width:0">'+svg.replace('<svg ','<svg style="width:100%;height:auto" ')+'</div>').join('')+'</body></html>');
run('clearCovariateResult()');assert.equal(el('covariateFigures').style.display,'none');assert.equal(run('COVARIATE_FIGURE_DATA'),null);
console.log('PASS: continuous/categorical mixed model, original-unit coefficients/SE and all 41 marginal probabilities match R nnet; four SVG charts, profile counts, probability sums/order, reference invariance and invalidation');

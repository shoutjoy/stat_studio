const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const nodes=new Map();
const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'0',style:{},innerHTML:'',textContent:'',classList:{add(){},remove(){},toggle(){}},setAttribute(){},addEventListener(){}});return nodes.get(id);};
const ctx=vm.createContext({console,Blob,document:{getElementById:el,addEventListener(){}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=s=>vm.runInContext(s,ctx);
// Balanced cells with nontrivial joint effects and every category in every class.
ctx.rows=[];ctx.labels=[];
for(let sex=0;sex<2;sex++)for(let grade=1;grade<=3;grade++)for(let c=0;c<3;c++){
  const count=12+sex*(c+1)*3+grade*(3-c)+((grade+sex+c)%3)*2;
  for(let i=0;i<count;i++){ctx.rows.push({a:i+0.1,b:i+0.2,sex,grade:'G'+grade});ctx.labels.push(c);}
}
run(`DATA=rows; HEADERS=['a','b','sex','grade']; SELECTED_VARS=['a','b'];
SELECTED_RESULT={model:'VVI',k:3,responsibilities:labels.map(c=>[0,1,2].map(j=>j===c?0.98:0.01))};
renderCovariateSection();setCovariateOption(0,'selected',true);setCovariateOption(1,'selected',true);`);
assert.equal(run('COVARIATE_SETTINGS.length'),2);
assert.equal(run('COVARIATE_SETTINGS[0].levels.length'),2);
assert.equal(run('COVARIATE_SETTINGS[1].levels.length'),3);
assert.match(el('covariateVariables').innerHTML,/기준범주/);
run('runCategoricalCovariates()');
assert.match(el('covariateStatus').textContent,/분석 완료/);
assert.equal(run('COVARIATE_RESULT.rows.length'),8);
assert.equal(el('generalCovariateReport').style.display,'block');
assert.match(el('generalCovariateReport-source').textContent,/한 모형에 동시 투입/);
assert.match(el('generalCovariateReport-source').textContent,/통계적으로 유의한 차이를 보이지 않았다/);
assert.match(el('generalCovariateReport-source').textContent,/변수 전체에 대한 총괄 검정/);
assert.equal(run('covariateAPAP(.00001)'),'*p* < .001');
assert.equal(run('covariateAPAP(.15)'),'*p* = .150');
assert.match(el('covariateResults').innerHTML,/OR 95%/);
assert.ok(Math.abs(run('covariateNormalP(1.95996398454)')-0.05)<1e-6);
// Compare JS maximum likelihood and observed-information SE to independent R implementation.
const csv=['sex,grade,profile',...ctx.rows.map((row,i)=>`${row.sex},${row.grade},${ctx.labels[i]}`)].join('\n');
const fixture=path.join(root,'temp','categorical-covariates-check.csv');
const script=path.join(root,'temp','categorical-covariates-check.R');
fs.writeFileSync(fixture,csv);
fs.writeFileSync(script,`args <- commandArgs(TRUE)
d <- read.csv(args[1])
d$sex <- factor(d$sex); d$grade <- factor(d$grade)
for (k in c(2,3)) for (ref in 0:(k-1)) {
  a <- subset(d, profile < k)
  a$profile <- relevel(factor(a$profile), ref=as.character(ref))
  fit <- nnet::multinom(profile ~ sex + grade, a, Hess=TRUE, trace=FALSE, maxit=1000, reltol=1e-13)
  s <- summary(fit)
  cat(paste(c(k,ref,as.vector(t(as.matrix(s$coefficients))),as.vector(t(as.matrix(s$standard.errors)))),collapse=","),"\\n")
}
`);
const rscript=process.env.RSCRIPT||'C:/Program Files/R/R-4.3.2/bin/Rscript.exe';
const output=execFileSync(rscript,[script,fixture],{encoding:'utf8'}).trim().split(/\r?\n/);
for(const line of output){
  const [k,reference,...numbers]=line.trim().split(',').map(Number);
  ctx.k=k;ctx.reference=reference;
  const fit=run(`(()=>{
    const subset=DATA.filter((_,i)=>labels[i]<k);
    const r={k,responsibilities:labels.filter(c=>c<k).map(c=>Array.from({length:k},(_,j)=>j===c?1:0))};
    const prepared=prepareCovariateData(subset,SELECTED_VARS,r,COVARIATE_SETTINGS,reference);
    return fitCovariateMultinomial(prepared.X,prepared.y,k);
  })()`);
  const actual=[...fit.beta,...fit.se];
  // R returns a coefficient vector for binary models; as.matrix forms one column.
  assert.equal(actual.length,numbers.length);
  actual.forEach((v,i)=>assert.ok(Math.abs(v-numbers[i])<2e-5,`k=${k}, ref=${reference}, index=${i}: JS ${v}, R ${numbers[i]}`));
}
// Complete-case filtering preserves posterior-to-row alignment, including numeric zero.
run(`DATA=[{a:null,b:1,sex:0,grade:1},...rows.map(r=>({...r}))];
DATA[1].sex=null;DATA[2].grade=' ';
const prep=prepareCovariateData(DATA,SELECTED_VARS,SELECTED_RESULT,COVARIATE_SETTINGS,0);`);
assert.equal(run('prep.lpaExcluded'),1);assert.equal(run('prep.covExcluded'),2);
assert.equal(run('prep.n'),ctx.rows.length-2);
assert.equal(run('categoryValue(0)'),'0');
assert.equal(run("categoryValue('  ')"),null);
run('DATA=rows;setCovariateOption(1,"reference","G3");runCategoricalCovariates()');
assert.match(el('covariateStatus').textContent,/분석 완료/);
assert.ok(run('COVARIATE_RESULT.rows.some(r=>r.reference==="G3")'));
run('setCovariateOption(0,"selected",false)');
assert.equal(run('COVARIATE_RESULT'),null);assert.equal(el('covariateResults').innerHTML,'');
assert.throws(()=>run('fitCovariateMultinomial([[1,0,0],[1,1,1],[1,0,0],[1,1,1]],[0,1,1,0],2)'),/특이/);
assert.throws(()=>run('fitCovariateMultinomial([[1,0],[1,0],[1,1],[1,1]],[0,0,1,1],2)'),/분리|수렴|특이/);
assert.throws(()=>run('prepareCovariateData(DATA,SELECTED_VARS,{...SELECTED_RESULT,k:1},COVARIATE_SETTINGS,0)'),/2개 이상/);
run(`COVARIATE_SETTINGS.forEach(s=>s.selected=false);runCategoricalCovariates()`);
assert.match(el('covariateStatus').textContent,/하나 이상/);
console.log('PASS: binary/multinomial coefficients and SE match R nnet for all profile references; category dummies, joint covariates, missing-row alignment, reference changes, invalidation, singularity and separation');

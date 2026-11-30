const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const XLSX=require('../temp/xlsx-0.20.3.full.min.cjs');
const {indexedDB}=require('../temp/fake-indexeddb/package/build/cjs/index.js');
const {randomUUID}=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const elements=new Map();let checks=[];
function el(id){if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',style:{},children:[],addEventListener(){},appendChild(node){this.children.push(node)},scrollIntoView(){}});return elements.get(id);}
const ctx=vm.createContext({console,XLSX,indexedDB,crypto:{randomUUID},URL,Blob,TextEncoder,Uint8Array,DataView,Date,
  document:{getElementById:el,createElement:()=>({}),addEventListener(){},querySelectorAll:s=>s.includes(':checked')?checks.filter(c=>c.checked):checks},
  makeChecks(names){checks=names.map(value=>({value,checked:true,closest(){return {classList:{toggle(){}}}}}));}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=code=>vm.runInContext(code,ctx);
run(`renderParcelSection=()=>{};renderVariableSelector=()=>makeChecks(HEADERS);renderParcelAnalysisSelector=()=>{};
downloadBlob=(blob,name)=>{savedBlob=blob;savedName=name;};
HEADERS=['숫자','문자','논리','빈칸','내 묶음'];
DATA=[{'숫자':0,'문자':'=1+1','논리':true,'빈칸':null,'내 묶음':1.25},
{'숫자':2.5,'문자':'한글 "따옴표"\\n다음 줄','논리':false,'빈칸':null,'내 묶음':3}];
PARCEL_VARS.add('내 묶음');makeChecks(HEADERS);setAnalysisVariables(['내 묶음']);
DATA_SOURCE={type:'googleSheet',url:'https://docs.google.com/spreadsheets/d/source_id/edit',sheetName:'설문'};`);
async function main(){
  const expected=run('JSON.stringify(dataExportSnapshot())');
  el('datasetName').value='엑셀 + 묶음';await run('saveDatasetLocal()');
  assert.match(el('parcelSaveStatus').textContent,/저장했습니다/);const id=el('savedDatasets').value;assert.ok(id);
  run('DATA=[];HEADERS=[];PARCEL_VARS.clear();DATA_SOURCE=null');el('savedDatasets').value=id;
  await run('loadDatasetLocal()');assert.equal(run('JSON.stringify(dataExportSnapshot())'),expected);
  assert.match(el('loadedDataSummary').textContent,/묶음 1개/);
  assert.equal(run('loadedGoogleSheetUrl()'),'https://docs.google.com/spreadsheets/d/source_id/edit');
  assert.throws(()=>run("loadedGoogleSheetUrl({type:'googleSheet',url:'https://evil.test/path'})"));
  el('googleExportTitle').value='설문 "자료"';run('exportDataToGoogleSheets()');
  assert.match(run('savedName'),/LPA_GoogleSheets_.*\.zip/);
  fs.writeFileSync(path.join(__dirname,'../temp/data-export-smoke.zip'),Buffer.from(await run('savedBlob.arrayBuffer()')));
  fs.writeFileSync(path.join(__dirname,'../temp/data-export-smoke.R'),run("googleSheetsRScript(dataExportSnapshot(),'설문 자료')"));
  assert.match(run("googleSheetsRScript(dataExportSnapshot(),'설문 자료')"),/gs4_auth\(scopes = "drive.file"\)/);
  assert.deepEqual(JSON.parse(run('JSON.stringify(parseParcelMetadata([["LPA_ANALYZER_DATA","1"],["parcel","묶음"]]))')),{parcels:['묶음'],selected:[],candidates:[]});
  assert.equal(run('parseParcelMetadata([["other",1]])'),null);
  run('DATA=[]');await run('saveDatasetLocal()');assert.match(el('parcelSaveStatus').textContent,/저장 실패/);
  console.log('PASS: IndexedDB dataset/parcel/selection/source round-trip, typed Unicode data, source URL validation, generated XLSX/R ZIP and Google metadata compatibility');
}
main().catch(error=>{console.error(error);process.exitCode=1});

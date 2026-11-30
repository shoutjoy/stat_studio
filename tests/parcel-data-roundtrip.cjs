const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const XLSX = require('../temp/xlsx-0.20.3.full.min.cjs');
const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const elements=new Map(); let checkboxes=[];
function el(id) {
  if(!elements.has(id)) elements.set(id,{value:'',style:{},textContent:'',innerHTML:'',addEventListener(){}});
  return elements.get(id);
}
const ctx=vm.createContext({console,XLSX,document:{getElementById:el,addEventListener(){},querySelectorAll(selector){
  if(selector==='#varTable .var-checkbox:checked') return checkboxes.filter(cb=>cb.checked);
  if(selector==='#varTable .var-checkbox') return checkboxes;
  return [];
}},makeCheckboxes(names){checkboxes=names.map(value=>({value,checked:true,closest(){return {classList:{toggle(){}}}}}))}});
vm.runInContext(script,ctx);
vm.runInContext(`renderParcelSection=()=>{};
renderVariableSelector=(selected=null)=>{makeCheckboxes(HEADERS); if(selected) setAnalysisVariables(selected); updateSelectedCount();};
updateSelectedCount=()=>renderParcelAnalysisSelector();
HEADERS=['문항1','문항2','내 묶음','한글_mean','문자열'];
DATA=[{문항1:0,문항2:2,'내 묶음':1,한글_mean:1,문자열:'=1+1'},
{문항1:null,문항2:4,'내 묶음':4,한글_mean:null,문자열:'쉼표, 따옴표 " 줄\\n바꿈'},
{문항1:1.25,문항2:2.5,'내 묶음':1.875,한글_mean:3,문자열:'한국어'}];
PARCEL_VARS.add('내 묶음'); PARCEL_VARS.add('한글_mean'); makeCheckboxes(HEADERS);
setAnalysisVariables(['내 묶음','한글_mean']);
PARCEL_SELECTED.add('문항2'); addSelectedItemsToAnalysis();
onParcelAnalysisToggle({value:'문항2',checked:false});`,ctx);
const expected=JSON.parse(vm.runInContext('JSON.stringify(DATA)',ctx));
const workbook=vm.runInContext('buildParcelWorkbook()',ctx);
assert.equal(workbook.Workbook.Sheets[1].Hidden,1);
const bytes=XLSX.write(workbook,{type:'buffer',bookType:'xlsx'});
const parsed=XLSX.read(bytes,{type:'buffer'});
assert.equal(parsed.Workbook.Sheets[1].Hidden,1);
ctx.loaded=parsed;
vm.runInContext('DATA=[]; HEADERS=[]; PARCEL_VARS.clear(); loadDataWorkbook(loaded)',ctx);
assert.equal(vm.runInContext('DATA.length',ctx),2);
vm.runInContext('toggleMissingRows()',ctx);
const restored=JSON.parse(vm.runInContext('JSON.stringify(DATA.map(({_sheetRow,...row})=>row))',ctx));
assert.deepEqual(restored,expected);
assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([...PARCEL_VARS])',ctx)),['내 묶음','한글_mean']);
assert.deepEqual(checkboxes.filter(cb=>cb.checked).map(cb=>cb.value),['내 묶음','한글_mean']);
assert.match(el('parcelAnalysisChecks').innerHTML,/내 묶음/);
assert.match(el('parcelAnalysisChecks').innerHTML,/문항2/);
assert.equal(vm.runInContext("ANALYSIS_ADDED_VARS.has('문항2')",ctx),true);
assert.equal(parsed.Sheets.Data.E2.t,'s'); assert.equal(parsed.Sheets.Data.E2.f,undefined);
// An intentional empty selection must survive reopening too.
vm.runInContext('setAnalysisVariables([])',ctx);
ctx.loaded=XLSX.read(XLSX.write(vm.runInContext('buildParcelWorkbook()',ctx),{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
vm.runInContext('loadDataWorkbook(loaded)',ctx);assert.equal(checkboxes.filter(cb=>cb.checked).length,0);
// Ordinary spreadsheet imports continue to work and clear the previous parcel metadata.
ctx.loaded={SheetNames:['Sheet1'],Sheets:{Sheet1:XLSX.utils.aoa_to_sheet([['x','y'],[0,2],[3,4]])}};
vm.runInContext('loadDataWorkbook(loaded)',ctx);
assert.equal(vm.runInContext('DATA[0].x',ctx),0);
assert.equal(vm.runInContext('PARCEL_VARS.size',ctx),0);
assert.equal(vm.runInContext('ANALYSIS_ADDED_VARS.size',ctx),0);
assert.equal(el('parcelAnalysisSelector').style.display,'none');
const originalWrite=XLSX.writeFile;
let saved;
XLSX.writeFile=(wb,name,options)=>{saved={wb,name,options}};
vm.runInContext('saveParcelData()',ctx);
XLSX.writeFile=originalWrite;
assert.match(saved.name,/LPA_묶음데이터_.*\.xlsx$/);assert.equal(saved.options.bookType,'xlsx');
assert.match(el('parcelSaveStatus').textContent,/저장 파일 생성 완료/);
vm.runInContext('DATA=[]; saveParcelData()',ctx);assert.match(el('parcelSaveStatus').textContent,/저장 실패/);
console.log('PASS: real XLSX serialization/reload; Unicode/custom parcel names; exact numeric, null, zero and text values; restored selections including none; ordinary imports; save action and empty-data error');

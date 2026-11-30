const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const elements = new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id, {value:'',style:{},textContent:'',addEventListener(){}});
  return elements.get(id);
}
let prompt;
const ctx = vm.createContext({console, AbortController, document:{getElementById:el,addEventListener(){},querySelectorAll(){return [];}},
  capture(value){prompt=value;},fetch:async()=>({ok:true,text:async()=> 'csv'}),
  XLSX:{read:()=>({SheetNames:['Sheet1'],Sheets:{Sheet1:{}}}),utils:{sheet_to_json:()=>[['a','b'],[1,2]]}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
vm.runInContext(`renderPreview=renderVariableSelector=renderParcelSection=showToast=()=>{};
saveUrlToDB=refreshSavedUrls=async()=>{};
loadGoogleSheetJSONP=async()=>[['a','b'],[1,2]];
callAI=async p=>{capture(p);return '\u0060\u0060\u0060r\\ndf <- 1\\n\u0060\u0060\u0060';};
SELECTED_VARS=['a','b'];
SELECTED_RESULT={k:1,model:'EII',BIC:1,AIC:1,SABIC:1,ICL:1,entropy:1,means:[[1,2]],weights:[1]};`,ctx);
async function main() {
  el('gsheetUrl').value='https://docs.google.com/spreadsheets/d/test_ID/edit#gid=123';
  el('gsheetName').value='설문 "응답"';
  await vm.runInContext('loadGoogleSheet()',ctx);
  // Editing the input after loading must not change the actual data provenance.
  el('gsheetUrl').value='https://docs.google.com/spreadsheets/d/other/edit';
  await vm.runInContext('generateRCode()',ctx);
  assert.match(prompt,/test_ID\/gviz\/tq\?tqx=out:csv&headers=1&sheet=%/);
  assert.ok(prompt.includes(encodeURIComponent('설문 "응답"')));
  assert.match(prompt,/df <- read.csv\(data_url, check.names = FALSE/);
  assert.doesNotMatch(prompt,/data_path/);
  assert.equal(el('rCodeResult-preview').textContent,'df <- 1');
  assert.equal(vm.runInContext('projectSnapshot().dataSource.url',ctx),'https://docs.google.com/spreadsheets/d/test_ID/edit#gid=123');
  vm.runInContext('processRawData([["a","b"],[3,4]])',ctx);
  await vm.runInContext('generateRCode()',ctx);
  assert.match(prompt,/data_path/);
  assert.doesNotMatch(prompt,/test_ID/);
  el('gsheetUrl').value='https://docs.google.com/spreadsheets/d/e/published/pub?gid=7&single=true&output=csv';
  await vm.runInContext('loadGoogleSheet()',ctx);
  await vm.runInContext('generateRCode()',ctx);
  assert.ok(prompt.includes(JSON.stringify(el('gsheetUrl').value)));
  const before = vm.runInContext('JSON.stringify(DATA_SOURCE)',ctx);
  vm.runInContext('processRawData([])',ctx);
  assert.equal(vm.runInContext('JSON.stringify(DATA_SOURCE)',ctx),before);
  console.log('PASS: Google Sheet import provenance, named-sheet CSV R prompt, published CSV, unchanged source after input edits/failed import, local import reset');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const nodes=new Map();let checks=[];
function el(id){
  if(!nodes.has(id)){
    const node={value:'',style:{},textContent:'',addEventListener(){}};
    Object.defineProperty(node,'innerHTML',{get(){return this.markup||''},set(value){
      this.markup=value;
      if(id==='varTable')checks=[...value.matchAll(/class="var-checkbox" value="([^"]+)" ([^>]*)/g)].map(m=>({value:m[1],checked:m[2].includes('checked'),closest(){return {classList:{toggle(){}}}}}));
    }});nodes.set(id,node);
  }return nodes.get(id);
}
const ctx=vm.createContext({console,document:{getElementById:el,addEventListener(){},querySelectorAll(s){
  if(s==='#varTable .var-checkbox:checked')return checks.filter(c=>c.checked);
  if(s==='#varTable .var-checkbox')return checks;
  return [];
}}});
const run=s=>vm.runInContext(s,ctx);
run(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
run('renderParcelSection=()=>{}');
// Enough distinct values for the actual variable selector to classify continuous columns.
run(`processRawData([['x','y','label'],...Array.from({length:30},(_,i)=>[i===2?null:i,i===5?' ':i*2,i===8?null:'group'])])`);
assert.equal(run('DATA.length'),28);
assert.match(el('missingRowsToggle').textContent,/다시 포함/);
assert.equal(run('MISSING_SOURCE_DATA.length'),30);
run("setAnalysisVariables(['x'])");assert.equal(run('DATA.length'),29);
assert.equal(run('DATA.some(r=>r._sheetRow===7)'),true);
run('toggleMissingRows()');assert.equal(run('DATA.length'),30);
run("setAnalysisVariables(['y'])");assert.equal(run('DATA.length'),30);
run('toggleMissingRows()');assert.equal(run('DATA.length'),29);
assert.equal(run('DATA.some(r=>r._sheetRow===7)'),false);
run('setAnalysisVariables([])');assert.equal(run('DATA.length'),27);
assert.equal(run('getSelectedVars().length'),0);
run('toggleMissingRows();toggleMissingRows();toggleMissingRows()');assert.equal(run('DATA.length'),30);
assert.equal(run('new Set(DATA.map(r=>r._sheetRow)).size'),30);
// Derived variables must also be calculated on rows currently excluded.
run("setAnalysisVariables(['x']);dropMissingRows();PARCEL_SELECTED=new Set(['x','y'])");
el('parcelName').value='combined';el('parcelMethod').value='mean';run('createParcel();toggleMissingRows()');
assert.equal(run('DATA.find(r=>r._sheetRow===4).combined'),4);
run("processRawData([['a','b'],[null,1],[2,null]])");assert.equal(run('DATA.length'),0);
assert.equal(el('missingRowsToggle').disabled,false);
run('toggleMissingRows()');assert.equal(run('DATA.length'),2);
run("processRawData([['fresh'],[0],[1]])");assert.equal(run('DATA.length'),2);
assert.equal(run('INCLUDE_MISSING_ROWS'),false);assert.equal(run('MISSING_SOURCE_DATA.length'),2);
console.log('PASS: actual selector and import, automatic exclusion, selected-column changes, include mode, no-selection fallback, repeated restoration, parcel calculation on excluded rows, all-missing recovery and fresh-import reset (DOM mocks)');

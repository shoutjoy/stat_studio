const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// Use the same SheetJS release as index.html; pass its local path if needed.
const XLSX = require(path.resolve(process.argv[2] || 'temp/xlsx-0.20.3.full.min.cjs'));
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, {value:'auto', disabled:true, addEventListener(type, fn) {this[type]=fn;}});
  return elements.get(id);
};
const ctx = vm.createContext({XLSX, TextDecoder, Uint8Array, Blob,
  document:{getElementById:element},
  setStatus(id, text) {element(id).textContent=text;},
  processRawData(rows) {ctx.rows=rows; ctx.DATA=rows.slice(1); ctx.HEADERS=rows[0]; ctx.clearCsvFile();},
  dataExportSnapshot() {return {headers:ctx.rows[0], rows:ctx.rows.slice(1)};},
  downloadBlob(blob, name) {ctx.download={blob,name};},
});
vm.runInContext(html.slice(html.indexOf('let CSV_FILE = null;'), html.indexOf('async function loadGoogleSheet()')), ctx);
vm.runInContext(html.slice(html.indexOf('function loadDataWorkbook(wb)'), html.indexOf('function processRawData(')), ctx);
const original = '유형,인원\n한글,9\n서울,10';
const cp949 = Uint8Array.from(Buffer.from('c0afc7fc2cc0cebff80ac7d1b1db2c390abcadbfef2c3130','hex'));
for (const [bytes, encoding] of [
  [Buffer.from(original), 'utf-8'],
  [Buffer.from('\uFEFF'+original), 'utf-8'],
  [cp949, 'euc-kr'],
  [Buffer.from('\uFEFF'+original, 'utf16le'), 'utf-16le'],
  [Buffer.from('\uFEFF'+original, 'utf16le').swap16(), 'utf-16be'],
  [Buffer.from(original, 'utf16le'), 'utf-16le'],
  [Buffer.from(original, 'utf16le').swap16(), 'utf-16be'],
]) {
  const decoded=ctx.decodeCsvBytes(bytes);
  assert.equal(decoded.encoding, encoding);
  assert.equal(decoded.text, original);
  ctx.importCsvFile({name:'한글.csv',bytes}, 'auto');
  assert.equal(ctx.rows[0][0], '유형');
  assert.equal(ctx.rows[1][0], '한글');
  assert.equal(ctx.rows[2][1], 10);
}
ctx.importCsvFile({name:'한글.csv',bytes:cp949}, 'auto');
element('csvEncoding').value='utf-8';
const before=ctx.rows;
ctx.reloadCsvEncoding();
assert.equal(ctx.rows, before, 'A failed decode must preserve the loaded dataset');
assert.match(element('csvEncodingStatus').textContent, /실패/);
element('csvEncoding').value='euc-kr';
ctx.reloadCsvEncoding();
assert.equal(ctx.rows[1][0], '한글');
ctx.importCsvFile({name:'quoted.csv',bytes:Buffer.from('이름,설명,점수\r\n"홍,길동","두 줄\n설명과 ""인용""",3.5')}, 'auto');
assert.equal(ctx.rows[1][0], '홍,길동');
assert.equal(ctx.rows[1][1], '두 줄\n설명과 "인용"');
assert.equal(ctx.rows[1][2], 3.5);
assert.throws(()=>ctx.decodeCsvBytes(Uint8Array.from([0xff]), 'utf-8'));
assert.throws(()=>ctx.importCsvFile({name:'empty.csv', bytes:new Uint8Array()}, 'auto'));
ctx.clearCsvFile();
assert.equal(element('csvReloadButton').disabled, true);
element('datasetName').value='수정 데이터';
ctx.saveUtf8Csv();
(async()=>{
  assert.equal(ctx.download.name, '수정 데이터_UTF8.csv');
  const bytes=new Uint8Array(await ctx.download.blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0,3)], [0xef,0xbb,0xbf]);
  ctx.importCsvFile({name:'roundtrip.csv',bytes}, 'auto');
  assert.equal(ctx.rows[1][0], '홍,길동');
  assert.equal(ctx.rows[1][1], '두 줄\n설명과 "인용"');
  console.log('CSV encoding tests passed: UTF-8, CP949, UTF-16, retry, failure preservation, quoted cells, UTF-8 BOM export round trip; app syntax checked.');
})().catch(error=>{console.error(error);process.exitCode=1;});

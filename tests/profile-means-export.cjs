const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const XLSX = require('../temp/xlsx-0.20.3.full.min.cjs');
const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
let saved, clipboard, fallback, removed = 0, focused = 0, denied = false, copyOK = true;
const messages = [];
const ctx = vm.createContext({console, XLSX: {...XLSX, writeFile(book, name, options) {
  saved = {book, name, options};
}}, navigator: {clipboard: {async writeText(text) {
  if (denied) throw new Error('Denied');
  clipboard = text;
}}}, document: {
  addEventListener() {}, getElementById() {return {addEventListener() {}};},
  activeElement: {focus() {focused++;}}, body: {appendChild() {}},
  createElement() {return {style: {}, setAttribute() {}, focus() {}, select() {fallback = this.value;}, remove() {removed++;}};},
  execCommand(command) {assert.equal(command, 'copy'); return copyOK;}
}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1], ctx);
ctx.captureToast = (message, error) => messages.push({message, error});
vm.runInContext(`
  showToast = captureToast;
  SELECTED_VARS = ['한글_mean', '상수'];
  DATA = [{'한글_mean':1,'상수':5},{'한글_mean':3,'상수':5},{'한글_mean':null,'상수':5}];
  SELECTED_RESULT = {model:'EEI',k:2,means:[[1.123456789,5],[3,5]],weights:[0.6,0.4]};
  exportProfileMeansExcel();
`, ctx);
assert.match(saved.name, /^LPA_프로파일별평균_EEI_k2_.*\.xlsx$/);
// Serialize and reopen a real XLSX rather than just checking the workbook object.
const bytes = XLSX.write(saved.book, {type:'buffer', bookType:'xlsx'});
const parsed = XLSX.read(bytes, {type:'buffer', cellNF:true});
assert.deepEqual(parsed.SheetNames, ['프로파일별 평균']);
const sheet = parsed.Sheets[parsed.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, {header:1});
assert.deepEqual(rows[0], ['데이터 구분','프로파일','n (%)','한글_mean','상수']);
assert.deepEqual(rows.map(row => row[0]), ['데이터 구분','Raw','Raw','표준화 (z)','표준화 (z)']);
assert.equal(rows[1][2], '1 (60.0%)'); // N=2: excludes the incomplete row, matching the displayed table.
assert.equal(rows[1][3], 1.123456789);
assert.equal(sheet.D2.t, 'n'); assert.equal(sheet.D2.z, '0.00');
assert.ok(Math.abs(rows[3][3] - (1.123456789-2)/Math.SQRT2) < 1e-12);
assert.equal(rows[3][4], 0);
async function main() {
  await vm.runInContext('copyProfileMeansMarkdown()', ctx);
  assert.match(clipboard, /^\| 데이터 구분 \| 프로파일 \| n \(%\) \| 한글_mean \| 상수 \|\n\| --- \| --- \| ---: \| ---: \| ---: \|/);
  assert.match(clipboard, /\| Raw \| P1 \| 1 \(60\.0%\) \| 1\.12 \| 5\.00 \|/);
  assert.match(clipboard, /\| 표준화 \(z\) \| P2 \| 1 \(40\.0%\) \| 0\.71 \| 0\.00 \|/);
  assert.equal(clipboard.split('\n').length, 6);
  denied = true;
  await vm.runInContext('copyProfileMeansMarkdown()', ctx);
  assert.equal(fallback, clipboard); assert.equal(removed, 1); assert.equal(focused, 1);
  copyOK = false;
  await vm.runInContext('copyProfileMeansMarkdown()', ctx);
  assert.equal(messages.at(-1).error, true); assert.equal(removed, 2);
  const escaped = vm.runInContext(`profileMeansMarkdown({headers:['a|b', 'x\\\\y\\nz', '<b>&'],rows:[]})`, ctx);
  assert.match(escaped, /a&#124;b/); assert.match(escaped, /x&#92;y<br>z/); assert.match(escaped, /&lt;b&gt;&amp;/);
  // Always export the currently selected model, with no stale table cache.
  vm.runInContext("SELECTED_RESULT = {...SELECTED_RESULT, model:'VVI', k:1, means:[[2,5]], weights:[1]}; exportProfileMeansExcel()", ctx);
  assert.match(saved.name, /_VVI_k1_/);
  assert.equal(XLSX.utils.sheet_to_json(saved.book.Sheets['프로파일별 평균'], {header:1}).length, 3);
  saved = null;
  vm.runInContext('SELECTED_RESULT=null; exportProfileMeansExcel()', ctx);
  assert.equal(saved, null); assert.equal(messages.at(-1).error, true);
  clipboard = null;
  await vm.runInContext('copyProfileMeansMarkdown()', ctx);
  assert.equal(clipboard, null);
  assert.match(html, /onclick="exportProfileMeansExcel\(\)"/);
  assert.match(html, /onclick="copyProfileMeansMarkdown\(\)"/);
  console.log('PASS: XLSX roundtrip, numeric precision/format, Raw/z, complete-row N, Markdown escaping, clipboard/fallback/failure cleanup, selected-model changes and no-result guards');
}
main().catch(error => {console.error(error); process.exitCode=1;});

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
const elements = new Map();
function element() {
  return {
    style: {}, children: [], active: false, attributes: {},
    set innerHTML(value) { this.markup = value; this.children = []; },
    get innerHTML() { return this.markup || ''; },
    classList: { toggle() {} }, setAttribute(key, value) { this.attributes[key] = value; },
    appendChild(child) { this.children.push(child); },
    querySelector() { return { getContext() { return {}; } }; },
    addEventListener() {}
  };
}
function getElementById(id) {
  if (!elements.has(id)) {
    const el = element(); el.classList.toggle = (_, active) => { el.active = active; };
    elements.set(id, el);
  }
  return elements.get(id);
}
let charts = [];
const ctx = vm.createContext({ console, document: {
  getElementById, createElement: element, addEventListener() {}, querySelectorAll() { return []; }
}, Chart: class {
  constructor(_, config) { this.config = config; charts.push(this); }
  destroy() { this.destroyed = true; }
} });
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1], ctx);
vm.runInContext(`
  SELECTED_VARS = ['x', 'y', 'z'];
  DATA = [{x:1,y:10,z:0},{x:3,y:14,z:0},{x:null,y:16,z:0}];
  BEST_RESULT = {k:2, means:[[1,10,0],[3,14,0]], weights:[0.5,0.5],
    model:'EEI',BIC:10,entropy:0.9,minClassProp:0.5};
  SELECTED_RESULT = BEST_RESULT;
  renderProfileSection();
`, ctx);
const modes = ['byProfile', 'byVariable', 'stdByProfile', 'stdByVariable'];
const buttons = ['btnViewByProfile', 'btnViewByVariable', 'btnViewStdByProfile', 'btnViewStdByVariable'];
for (const mode of [...modes, 'byProfile']) {
  const oldCharts = charts; charts = [];
  vm.runInContext(`switchProfileView('${mode}')`, ctx);
  assert.ok(oldCharts.every(chart => chart.destroyed));
  const byProfile = mode.endsWith('Profile');
  const std = mode.startsWith('std');
  assert.equal(charts.length, byProfile ? 2 : 3);
  buttons.forEach((id, i) => {
    assert.equal(getElementById(id).active, modes[i] === mode);
    assert.equal(getElementById(id).attributes['aria-pressed'], String(modes[i] === mode));
  });
  assert.equal(getElementById('profileChartsGridByProfile').style.display, byProfile ? '' : 'none');
  assert.equal(getElementById('profileChartsGridByVariable').style.display, byProfile ? 'none' : '');
  assert.equal(charts[0].config.data.datasets.length, 1);
  const data = charts[0].config.data.datasets[0].data;
  const expected = std ? [-Math.SQRT1_2, byProfile ? -Math.SQRT1_2 : Math.SQRT1_2] : [1, byProfile ? 10 : 3];
  expected.forEach((value, i) => assert.ok(Math.abs(data[i] - value) < 1e-12));
  assert.ok(charts.every(c => c.config.options.scales.y.min === charts[0].config.options.scales.y.min));
  assert.ok(charts.every(c => c.config.options.scales.y.max === charts[0].config.options.scales.y.max));
}
const table = getElementById('profileTable').innerHTML;
assert.match(table, /<th>데이터 구분<\/th><th>프로파일<\/th><th>n \(%\)<\/th><th>x<\/th>/);
const rows = [...table.matchAll(/<tr><td>(.*?)<\/td>[\s\S]*?<\/tr>/g)];
assert.deepEqual(rows.map(row => row[1]), ['Raw','Raw','표준화 (z)','표준화 (z)']);
assert.ok(rows.every(row => [...row[0].matchAll(/<td>/g)].length === 6));
assert.match(rows[0][0], /1\.00<\/td><td>10\.00<\/td><td>0\.00/);
assert.match(rows[2][0], /-0\.71<\/td><td>-0\.71<\/td><td>0\.00/);
console.log('PASS: four profile views, Raw/z values, missing rows and constant variable, chart cleanup, shared axes, stacked mean table');

// Combined chart data/axis semantics, line mode and deterministic reporting.
getElementById('combinedProfileChart').getContext=()=>({});
getElementById('combinedMode').value='dual';
getElementById('combinedAxis').value='variables';
vm.runInContext(`FIT_RESULTS=[SELECTED_RESULT]; renderCombinedChart();`,ctx);
let combined=charts.at(-1).config;
assert.equal(combined.data.datasets.length,4);
assert.deepEqual(Array.from(combined.data.datasets[0].data),[1,10,0]);
assert.equal(combined.data.datasets[1].yAxisID,'z');
assert.ok(combined.options.scales.z);
getElementById('combinedAxis').value='profiles';
getElementById('combinedMode').value='raw';
vm.runInContext('renderCombinedChart()',ctx);
combined=charts.at(-1).config;
assert.equal(combined.data.datasets.length,6);
assert.deepEqual(Array.from(combined.data.datasets[0].data),[1,3]);
assert.equal(combined.options.scales.z,undefined);
getElementById('profileChartType').value='line';
vm.runInContext("switchProfileView('stdByProfile')",ctx);
assert.equal(charts.at(-1).config.type,'line');
vm.runInContext(`SELECTED_RESULT.converged=false; renderGeneralProfileReport(); renderGeneralFitReport();`,ctx);
assert.match(getElementById('generalProfileReport-source').textContent,/미수렴/);
assert.match(getElementById('generalProfileReport-source').textContent,/N = 2/);
assert.match(getElementById('generalFitReport-source').textContent,/ΔBIC/);
console.log('PASS: fusion axes, transposed series, line mode, missing-row N and nonconvergence in general reports');
getElementById('profileChartType').value='mixed';
for (const mode of modes) {
  vm.runInContext(`switchProfileView('${mode}')`,ctx);
  const chart=charts.at(-1).config;
  assert.equal(chart.data.datasets.length,2);
  assert.equal(chart.data.datasets[0].type,'bar');
  assert.equal(chart.data.datasets[1].type,'line');
  assert.deepEqual(chart.data.datasets[0].data,chart.data.datasets[1].data);
}
vm.runInContext("setCombinedMode('z')",ctx);
assert.equal(getElementById('combinedModeZ').attributes['aria-pressed'],'true');
assert.equal(getElementById('combinedModeRaw').attributes['aria-pressed'],'false');
console.log('PASS: combined-mode buttons and mixed bar/line charts in all four views');

// Layout/zoom must survive data-view changes and preserve the numeric axis range.
getElementById('profileChartLayout').value = '2';
getElementById('profileChartZoom').value = '100';
vm.runInContext("switchProfileView('stdByProfile')", ctx);
const originalRange = charts.at(-1).config.options.scales.y;
vm.runInContext('changeProfileChartZoom(25)', ctx);
assert.equal(getElementById('profileChartZoom').value, '125');
assert.match(getElementById('profileChartsGridByProfile').style.cssText, /--profile-columns:2/);
assert.match(getElementById('profileChartsGridByProfile').style.cssText, /--profile-zoom:1.25/);
assert.match(getElementById('profileChartsGridByProfile').children[0].innerHTML, /height:375px/);
assert.equal(charts.at(-1).config.options.scales.x.ticks.font.size, 11.25);
assert.equal(charts.at(-1).config.options.scales.y.min, originalRange.min);
assert.equal(charts.at(-1).config.options.scales.y.max, originalRange.max);
for (const layout of ['1','2','3','4','auto']) {
  getElementById('profileChartLayout').value = layout;
  for (const mode of modes) {
    vm.runInContext(`switchProfileView('${mode}')`, ctx);
    const grid = getElementById(mode.endsWith('Profile') ? 'profileChartsGridByProfile' : 'profileChartsGridByVariable');
    assert.match(grid.style.cssText, /--profile-zoom:1.25/);
    assert.ok(grid.style.cssText.includes(layout === 'auto' ? 'auto-fit' : `--profile-columns:${layout}`));
  }
}
vm.runInContext('changeProfileChartZoom(1000)', ctx);
assert.equal(getElementById('profileChartZoom').value, '200');
vm.runInContext('changeProfileChartZoom(-1000)', ctx);
assert.equal(getElementById('profileChartZoom').value, '50');
vm.runInContext('changeProfileChartZoom(0)', ctx);
assert.equal(getElementById('profileChartZoom').value, '100');
console.log('PASS: all layouts in all four views, scaled chart dimensions/fonts, unchanged values/axis, zoom limits and reset');

// Exercise actual drag handlers, pointer cleanup, per-card state and zoom interaction.
vm.runInContext("switchProfileView('byProfile')", ctx);
let resizeCalls = 0;
vm.runInContext('profileChartInstances', ctx).forEach(chart => { chart.resize = () => resizeCalls++; });
const box = {style:{height:'300px'}, getBoundingClientRect(){return {height:parseFloat(this.style.height)}}};
const listeners = new Map();
const handle = {
  parentElement:{querySelector(){return box}}, attributes:{},
  setAttribute(name,value){this.attributes[name]=value},
  setPointerCapture(id){this.pointer=id},hasPointerCapture(id){return this.pointer===id},releasePointerCapture(){this.pointer=null},
  addEventListener(type,fn){listeners.set(type,fn)},removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type)}
};
ctx.dragStart = {button:0,currentTarget:handle,clientY:100,pointerId:7,preventDefault(){}};
vm.runInContext('startProfileChartResize(dragStart,0)',ctx);
listeners.get('pointermove')({pointerId:8,clientY:900});
assert.equal(box.style.height,'300px');
listeners.get('pointermove')({pointerId:7,clientY:280});
assert.equal(box.style.height,'480px');assert.equal(resizeCalls,1);
listeners.get('pointerup')({pointerId:7});
assert.equal(listeners.size,0);assert.equal(handle.pointer,null);
vm.runInContext('renderProfileCharts()',ctx);
const cards = getElementById('profileChartsGridByProfile').children;
assert.match(cards[0].innerHTML,/height:480px/);assert.match(cards[1].innerHTML,/height:300px/);
assert.match(cards[0].innerHTML,/class="profile-resize-handle"/);
vm.runInContext('changeProfileChartZoom(25)',ctx);
assert.match(getElementById('profileChartsGridByProfile').children[0].innerHTML,/height:600px/);
vm.runInContext('profileChartInstances',ctx)[0].resize=()=>{};
ctx.keyEvent={key:'ArrowUp',currentTarget:handle,preventDefault(){}};
vm.runInContext('keyboardProfileChartResize(keyEvent,0)',ctx);
assert.equal(box.style.height,'562.5px');
ctx.keyEvent.key='Home';vm.runInContext('keyboardProfileChartResize(keyEvent,0)',ctx);
assert.equal(box.style.height,'375px');
ctx.handle=handle;
vm.runInContext('resizeProfileChart(handle,0,99999)',ctx);assert.equal(box.style.height,'1500px');
vm.runInContext('resizeProfileChart(handle,0,0)',ctx);assert.equal(box.style.height,'187.5px');
vm.runInContext('startProfileChartResize(dragStart,0)',ctx);
listeners.get('pointercancel')({pointerId:7});assert.equal(listeners.size,0);
console.log('PASS: individual drag resize, pointer isolation/cleanup/cancel, retained height, zoom, keyboard reset and bounds');

// Profile buttons isolate both bar/line series, including a transposed X axis.
getElementById('combinedAxis').value='variables';
for (const mode of ['dual','raw','z']) {
  getElementById('combinedMode').value=mode;
  vm.runInContext('selectCombinedProfile(1)',ctx);
  const config=charts.at(-1).config;
  assert.equal(config.data.datasets.length,2);
  assert.ok(config.data.datasets.every(dataset=>dataset.label.startsWith('P2 ')));
  const expected=mode==='z'?[Math.SQRT1_2,Math.SQRT1_2,0]:[3,14,0];
  expected.forEach((value,index)=>assert.ok(Math.abs(config.data.datasets[0].data[index]-value)<1e-12));
  assert.match(getElementById('combinedProfileFilter').innerHTML,/aria-pressed="true" onclick="selectCombinedProfile\(1\)"/);
}
getElementById('combinedAxis').value='profiles';
getElementById('combinedMode').value='raw';
vm.runInContext('renderCombinedChart()',ctx);
assert.deepEqual(Array.from(charts.at(-1).config.data.labels),['P2']);
assert.deepEqual(Array.from(charts.at(-1).config.data.datasets[0].data),[3]);
assert.deepEqual(Array.from(charts.at(-1).config.data.datasets[2].data),[14]);
vm.runInContext('selectCombinedProfile(-1)',ctx);
assert.deepEqual(Array.from(charts.at(-1).config.data.labels),['P1','P2']);
vm.runInContext('selectCombinedProfile(0); SELECTED_RESULT={...SELECTED_RESULT}; renderCombinedChart()',ctx);
assert.equal(vm.runInContext('combinedProfileFilter',ctx),-1);
assert.deepEqual(Array.from(charts.at(-1).config.data.labels),['P1','P2']);
vm.runInContext('selectCombinedProfile(999)',ctx);
assert.equal(vm.runInContext('combinedProfileFilter',ctx),-1);
console.log('PASS: combined single-profile/all buttons in Raw/Z/dual modes, transposed values, invalid selection and model-change reset');

// The handle below the whole grid distributes a drag over rows and preserves
// individual height differences, without recreating charts during a drag.
const commonBoxes = Array.from({length:4},()=>({style:{}}));
const commonCards = commonBoxes.map((box,index)=>({
  getBoundingClientRect(){return {top:index<2?0:450}},
  querySelector(selector){return selector==='.chart-box'?box:{setAttribute(){}}}
}));
getElementById('profileChartsGridByProfile').children=commonCards;
getElementById('profileChartZoom').value='125';
ctx.commonCharts=Array.from({length:4},()=>({resize(){},destroy(){}}));
vm.runInContext("profileViewMode='byProfile';profileChartHeights.clear();profileChartHeights.set(profileChartHeightKey(1),420);profileChartInstances=commonCharts",ctx);
const commonListeners=new Map();
const commonHandle={setPointerCapture(id){this.pointer=id},hasPointerCapture(id){return this.pointer===id},releasePointerCapture(){this.pointer=null},addEventListener(name,fn){commonListeners.set(name,fn)},removeEventListener(name){commonListeners.delete(name)}};
ctx.commonStart={button:0,currentTarget:commonHandle,pointerId:9,clientY:100,preventDefault(){}};
vm.runInContext('startProfileGridResize(commonStart)',ctx);
commonListeners.get('pointermove')({pointerId:8,clientY:350});assert.equal(commonBoxes[0].style.height,undefined);
commonListeners.get('pointermove')({pointerId:9,clientY:200});assert.equal(commonBoxes[0].style.height,'425px');
commonListeners.get('pointermove')({pointerId:9,clientY:350});
assert.deepEqual(commonBoxes.map(box=>box.style.height),['500px','650px','500px','500px']);
assert.equal(vm.runInContext('profileChartInstances===commonCharts',ctx),true);
commonListeners.get('pointercancel')({pointerId:9});assert.equal(commonListeners.size,0);assert.equal(commonHandle.pointer,null);
ctx.commonKey={key:'Home',preventDefault(){}};
vm.runInContext('keyboardProfileGridResize(commonKey)',ctx);
assert.ok(commonBoxes.every(box=>box.style.height==='375px'));
ctx.commonKey.key='ArrowDown';vm.runInContext('keyboardProfileGridResize(commonKey)',ctx);
assert.ok(commonBoxes.every(box=>box.style.height==='412.5px'));
vm.runInContext('resizeProfileGrid(profileGridResizeContext(),-99999)',ctx);
assert.ok(commonBoxes.every(box=>box.style.height==='187.5px'));
vm.runInContext('renderProfileCharts()',ctx);
assert.match(getElementById('profileChartsGridByProfile').children[0].innerHTML,/height:187.5px/);
console.log('PASS: whole-grid handle, multi-row/zoom drag math, independent height differences, pointer cleanup, keyboard/reset, bounds and retained sizes');

// Right rail adjusts the grid width within the parent's content box.
const frame=getElementById('profileGridFrame');frame.parentElement={clientWidth:1240};
frame.getBoundingClientRect=()=>({width:1200*(parseFloat(frame.style.width)||100)/100});
ctx.getComputedStyle=()=>({paddingLeft:'20px',paddingRight:'20px'});
vm.runInContext('profileChartInstances',ctx).forEach(chart=>chart.resize=()=>{});
ctx.widthStart={button:0,currentTarget:commonHandle,pointerId:11,clientX:1200,preventDefault(){}};
vm.runInContext('startProfileGridWidthResize(widthStart)',ctx);
commonListeners.get('pointermove')({pointerId:10,clientX:900});assert.equal(frame.style.width,undefined);
commonListeners.get('pointermove')({pointerId:11,clientX:900});assert.equal(frame.style.width,'75%');
commonListeners.get('pointermove')({pointerId:11,clientX:600});assert.equal(frame.style.width,'50%');
commonListeners.get('pointerup')({pointerId:11});assert.equal(commonListeners.size,0);
ctx.widthKey={key:'ArrowRight',preventDefault(){}};vm.runInContext('keyboardProfileGridWidthResize(widthKey)',ctx);
assert.equal(frame.style.width,'52.5%');
ctx.widthKey.key='Home';vm.runInContext('keyboardProfileGridWidthResize(widthKey)',ctx);assert.equal(frame.style.width,'100%');
vm.runInContext('resizeProfileGridWidth(0)',ctx);assert.ok(Math.abs(frame.getBoundingClientRect().width-320)<1e-10);
vm.runInContext('resizeProfileGridWidth(99999)',ctx);assert.equal(frame.style.width,'100%');
vm.runInContext("switchProfileView('stdByVariable')",ctx);assert.equal(frame.style.width,'100%');
console.log('PASS: right-hand width rail, drag/pointer cleanup, content-box bounds, keyboard/full-width reset and preserved view layout');

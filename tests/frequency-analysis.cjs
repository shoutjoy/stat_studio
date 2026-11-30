const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const painted = [], downloads = [], copies = [], exported=[], rotations=[], rectangles=[];
function element(tag='div') {
  return {
    tag, children:[], style:{}, checked:false, value:'', textContent:'',
    append(...nodes){this.children.push(...nodes);},
    appendChild(node){this.children.push(node);return node;},
    attributes:{},replaceChildren(){this.children=[];}, remove(){}, setAttribute(key,value){this.attributes[key]=value;}, addEventListener(){},
    set innerHTML(value){this.markup=value;this.children=[];if(value.includes('<tbody>'))this.children.push(element('tbody'));},
    get innerHTML(){return this.markup||'';},
    querySelector(tag){return this.children.find(n=>n.tag===tag);},
    querySelectorAll(selector){
      const all=this.children.flatMap(n=>[n,...(n.children?n.querySelectorAll('*'):[])]);
      return all.filter(n=>selector==='*'||(selector==='input:checked'?n.tag==='input'&&n.checked:n.tag===selector));
    },
    click(){downloads.push({name:this.download,href:this.href});},
    getContext(){return {scale(){},save(){},restore(){},translate(){},rotate(angle){rotations.push(angle);},fillRect(...rect){rectangles.push(rect);},beginPath(){},moveTo(){},lineTo(){},stroke(){},drawImage(){},
      measureText(t){return {width:String(t).length*7};},fillText(t){painted.push(t);}};},
    toDataURL(){exported.push({width:this.width,height:this.height});return 'data:image/png;base64,test';}
  };
}
const ids = new Map();
const get=id=>{if(!ids.has(id))ids.set(id,element());return ids.get(id);};
get('missing').checked=false;
const doc={documentElement:element('html'),open(){},write(markup){this.markup=markup;},close(){},getElementById:get,
  createElement:element,createTextNode:text=>({textContent:text}),addEventListener(){},body:element('body')};
const popup={document:doc,focus(){this.focused=true;},close(){this.closed=true;},
  navigator:{clipboard:{async write(items){copies.push(items);}}},
  Blob,ClipboardItem:class{constructor(items){this.items=items;}}};
let openCount=0;
const settingsStore=new Map();
settingsStore.set('lpa-frequency-appearance',JSON.stringify({fontSize:16,theme:'light'})); // Previous settings migrate once to the new default.
const context=vm.createContext({document:{addEventListener(){},getElementById:get},window:{addEventListener(){},localStorage:{getItem:key=>settingsStore.get(key),setItem:(key,value)=>settingsStore.set(key,value)},open(){openCount++;return popup;}},console});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],context);
context.rows=[{group:'A',code:0},{group:'A',code:1},{group:'B',code:0},{group:null,code:1},{group:' ',code:0}];
vm.runInContext("DATA=rows.map((r,i)=>({...r,continuous:i+0.25}));HEADERS=['group','code','continuous'];",context);
const results=vm.runInContext("frequencySummary(DATA,HEADERS,true)",context);
assert.equal(results[0].total,5);assert.equal(results[0].missing,2);
assert.deepEqual(Array.from(results[0].levels,l=>[l.level,l.count,l.percent]),[['A',2,40],['B',1,20],['(결측)',2,40]]);
const valid=vm.runInContext("frequencySummary(DATA,['group'],false)[0]",context);
assert.equal(valid.total,3);assert.ok(Math.abs(valid.levels[0].percent-200/3)<1e-10);
const empty=vm.runInContext("frequencySummary([{x:null},{x:NaN},{x:' '}],['x'],false)[0]",context);
assert.equal(empty.total,0);assert.equal(empty.levels.length,0);
const hostile=vm.runInContext("frequencySummary([{x:'__proto__'},{x:'<img src=x onerror=alert(1)>'}],['x'])[0]",context);
assert.equal(hostile.total,2);assert.equal(hostile.levels.length,2);
vm.runInContext('openFrequencyPopup()',context);
assert.equal(openCount,1);assert.equal(popup.focused,true);
assert.equal(doc.documentElement.style.fontSize,'22px');
assert.equal(get('missing').checked,false);
assert.match(get('basis').textContent,/결측 제외/);
assert.doesNotMatch(doc.markup, /id="missing" type="checkbox" checked/);
assert.equal(doc.documentElement.attributes['data-theme'],'light');
const firstCanvas=()=>get('charts').children[0].children[2].children[0];
assert.equal(firstCanvas().width,1920);assert.equal(firstCanvas().height,1200);
get('fontUp').onclick();assert.equal(doc.documentElement.style.fontSize,'23px');
get('fontDown').onclick();assert.equal(doc.documentElement.style.fontSize,'22px');
get('theme').value='dark';get('theme').onchange();assert.equal(doc.documentElement.attributes['data-theme'],'dark');
get('lockRatio').checked=false;get('lockRatio').onchange();
get('imageWidth').value='1200';get('imageHeight').value='600';get('applySize').onclick();
assert.equal(firstCanvas().width,2400);assert.equal(firstCanvas().height,1200);
assert.match(get('imageInfo').textContent,/2400 × 1200px/);
get('resolution').value='1';get('resolution').onchange();
assert.equal(firstCanvas().width,1200);assert.equal(firstCanvas().height,600);
get('imageColumns').value='1';get('imageColumns').onchange();get('downloadAll').onclick();
assert.deepEqual(exported.at(-1),{width:1248,height:1272});
get('imageWidth').value='99999';get('imageHeight').value='1';get('applySize').onclick();
assert.equal(get('imageWidth').value,'2400');assert.equal(get('imageHeight').value,'320');
assert.equal(JSON.parse(settingsStore.get('lpa-frequency-appearance')).theme,'dark');
const restored=JSON.parse(settingsStore.get('lpa-frequency-appearance'));
assert.equal(restored.width,2400);assert.equal(restored.resolution,1);
get('theme').value='light';get('theme').onchange();get('fontReset').onclick();
assert.equal(doc.documentElement.style.fontSize,'22px');
get('imageTemplate').value='wide';get('imageTemplate').onchange();
assert.equal(firstCanvas().width,1200);assert.equal(firstCanvas().height,675);
get('sizeUp').onclick();assert.equal(firstCanvas().width,1320);assert.equal(firstCanvas().height,743);
get('sizeReset').onclick();assert.equal(firstCanvas().width,1200);assert.equal(firstCanvas().height,675);
get('lockRatio').checked=true;get('lockRatio').onchange();
get('imageWidth').value='1600';get('imageWidth').onchange();
assert.equal(firstCanvas().width,1600);assert.equal(firstCanvas().height,900);
get('imageHeight').value='675';get('imageHeight').onchange();
assert.equal(firstCanvas().width,1200);assert.equal(firstCanvas().height,675);
get('imageTemplate').value='categories';get('imageTemplate').onchange();
assert.ok(rotations.some(angle=>Math.abs(angle+Math.PI/4)<1e-9));
get('labelAngle').value='90';get('labelAngle').oninput();
assert.ok(rotations.some(angle=>Math.abs(angle+Math.PI/2)<1e-9));
assert.equal(get('angleValue').textContent,'90°');
get('imageTemplate').value='horizontal';get('imageTemplate').onchange();
assert.equal(get('orientation').value,'horizontal');assert.equal(get('labelAngle').disabled,true);
assert.ok(rectangles.slice(-30).some(r=>r[2]>r[3] && r[2]<1200));
get('orientation').value='vertical';get('orientation').onchange();
assert.equal(get('labelAngle').disabled,false);
assert.ok(!painted.some(text=>String(text).includes('가로축: 레벨')));
context.longCanvas=element('canvas');
vm.runInContext(`drawFrequencyChart(longCanvas,{variable:'many levels',total:30,levels:Array.from({length:30},(_,i)=>({level:'긴 범주 레벨 '+i,count:1,percent:100/30}))},{orientation:'horizontal',width:1200,height:600,resolution:1,fontSize:22});`,context);
assert.ok(context.longCanvas.height>600);
assert.ok(rectangles.every(r=>r.every(Number.isFinite)&&r[2]>=0&&r[3]>=0));
assert.equal(JSON.parse(settingsStore.get('lpa-frequency-appearance')).version,2);
const chartControl=(index,key)=>get('charts').children[index].querySelectorAll('*').find(node=>node.attributes?.['data-chart-control']===key);
const chartCanvas=index=>get('charts').children[index].children[2].children[0];
const peerSize={width:chartCanvas(1).width,height:chartCanvas(1).height};
chartControl(0,'orientation').value='horizontal';chartControl(0,'orientation').onchange();
assert.equal(chartControl(0,'angle').disabled,true);
assert.equal(chartControl(1,'orientation').value,'vertical');
assert.equal(chartControl(1,'angle').disabled,false);
chartControl(0,'levelUp').onclick();chartControl(0,'fontUp').onclick();chartControl(0,'imageUp').onclick();
assert.equal(chartCanvas(0).width,1320);assert.deepEqual({width:chartCanvas(1).width,height:chartCanvas(1).height},peerSize);
const individualText=get('charts').children[0].children[1].children[2].children.at(-1).textContent;
assert.match(individualText,/레벨 18\.0px/);assert.match(individualText,/글자 110%/);
get('totals').checked=true;get('totals').onchange(); // Rerender preserves the per-variable override.
assert.equal(chartControl(0,'orientation').value,'horizontal');assert.equal(chartCanvas(0).width,1320);
assert.equal(chartControl(1,'orientation').value,'vertical');
get('charts').children[0].children[1].children[0].onclick();assert.equal(exported.at(-1).width,1320);
chartControl(0,'orientation').value='vertical';chartControl(0,'orientation').onchange();
chartControl(0,'angle').value='60';chartControl(0,'angle').onchange();
assert.equal(chartControl(0,'angle').value,'60');assert.equal(chartControl(1,'angle').value,'0');
chartControl(0,'reset').onclick();assert.equal(chartCanvas(0).width,1200);assert.equal(chartControl(0,'angle').value,'0');
get('totals').checked=false;get('totals').onchange();
get('missing').checked=true;get('missing').onchange();
assert.equal(get('choices').querySelectorAll('input:checked').length,2);
assert.equal(get('charts').children.length,2);
assert.match(get('basis').textContent,/결측 포함/);
assert.ok(painted.includes('40.0%'));
const tableHTML=()=>get('frequencyTable').innerHTML;
assert.equal(get('choices').querySelectorAll('input').length,2);
assert.match(tableHTML(),/rowspan="3"/);
assert.equal((tableHTML().match(/>group<\/td>/g)||[]).length,1);
assert.doesNotMatch(tableHTML(),/continuous|전체 \(합계\)/);
assert.match(tableHTML(),/비율\(%\)/);
get('totals').checked=true;get('totals').onchange();
assert.match(tableHTML(),/전체 \(합계\)/);assert.match(tableHTML(),/rowspan="4"/);
get('totals').checked=false;get('totals').onchange();
vm.runInContext('openFrequencyPopup()',context);assert.equal(openCount,1);
get('missing').checked=false;get('missing').onchange();
assert.match(get('basis').textContent,/결측 제외/);
assert.match(tableHTML(),/66\.7/);assert.match(tableHTML(),/rowspan="2"/);
get('downloadAll').onclick();assert.equal(downloads.at(-1).name,'frequency-all.png');
get('charts').children[0].children[1].children[0].onclick();
assert.equal(downloads.at(-1).name,'frequency-group.png');
(async()=>{
  await get('copy').onclick();
  assert.match(await copies[0][0].items['text/plain'].text(),/변수\tLevel\t빈도\t비율\(%\)/);
  const copiedHTML=await copies[0][0].items['text/html'].text();
  assert.match(copiedHTML,/rowspan="2"/);
  assert.doesNotMatch(copiedHTML,/continuous|전체 \(합계\)/);
  assert.match(vm.runInContext('frequencyTableMarkup([frequencySummary([{x:"<img>"}], ["x"])[0]])',context),/&lt;img&gt;/);
  get('none').onclick();assert.equal(get('copy').disabled,true);assert.equal(get('charts').children.length,0);
  get('all').onclick();assert.equal(get('charts').children.length,2);
  get('coded').checked=true;get('coded').onchange();
  assert.equal(get('choices').querySelectorAll('input').length,3);
  assert.doesNotMatch(tableHTML(),/continuous/);
  get('all').onclick();assert.match(tableHTML(),/continuous/);
  get('coded').checked=false;get('coded').onchange();assert.doesNotMatch(tableHTML(),/continuous/);
  vm.runInContext("DATA=[{group:'new',code:1},{group:'other',code:0}];",context);
  get('refresh').onclick();assert.match(get('basis').textContent,/2행/);
  assert.match(tableHTML(),/>new<\/td>/);
  get('close').onclick();assert.equal(popup.closed,true);
  vm.runInContext("let frequencyNotice='';showToast=message=>{frequencyNotice=message;};window.open=()=>null;openFrequencyPopup();",context);
  assert.match(vm.runInContext('frequencyNotice',context),/팝업이 차단/);
  vm.runInContext("DATA=[];openFrequencyPopup();",context);
  assert.match(vm.runInContext('frequencyNotice',context),/데이터를 불러/);
  assert.match(html,/id="frequencyAnalysisButton" onclick="openFrequencyAnalysis\(\)"/);
  console.log('PASS: frequency tables/clipboard, defaults and templates; independent graph orientation, label size/angle, font/image zoom, peer isolation, rerender retention, reset and PNG output (DOM/canvas mocks)');
})().catch(error=>{console.error(error);process.exitCode=1;});

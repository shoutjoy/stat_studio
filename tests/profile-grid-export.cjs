const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const downloads=[],errors=[],rendered=[],canvases=[],draws=[];let fail=false,observed=false;
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
const paint={scale(){},fillRect(){},strokeRect(){},measureText(text){return {width:text.length*7}},fillText(){},drawImage(...args){draws.push(args)}};
function canvas(){const node={width:0,height:0,getContext(){return {canvas:node,...paint}},toBlob(callback){callback(fail?null:{type:'image/png'})},getBoundingClientRect(){return rect(120,260,360,350)}};canvases.push(node);return node;}
function element(){return {style:{},dataset:{},attributes:{},clientWidth:1200,clientHeight:800,children:[],value:'',classList:{add(){},remove(){}},setAttribute(key,value){this.attributes[key]=value},focus(){this.focused=true},listeners:new Map(),addEventListener(type,fn){this.listeners.set(type,fn)},removeEventListener(type){this.listeners.delete(type)},setPointerCapture(id){this.pointer=id},hasPointerCapture(id){return this.pointer===id},releasePointerCapture(){this.pointer=null},appendChild(child){this.children.push(child)},set innerHTML(value){this.markup=value;this.children=[]},get innerHTML(){return this.markup||''},getBoundingClientRect(){return rect(100,200,parseFloat(this.style.width)||816,parseFloat(this.style.height)||1116)},querySelector(selector){if(selector==='canvas')return this.plot||(this.plot=canvas());return {clientWidth:360,clientHeight:350,textContent:'프로파일 1 · n=100 · 표준화 (z)',getBoundingClientRect:()=>rect(112,212,360,24)}},querySelectorAll(){return this.children}};}
const nodes=new Map();function el(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
const frames=[rect(100,200,400,500),rect(516,200,400,400),rect(100,716,400,600),rect(516,716,400,500)];
el('profileChartsGridByProfile').children=frames.map(frame=>({...element(),getBoundingClientRect:()=>frame}));
const ctx=vm.createContext({console,document:{addEventListener(){},getElementById:el,createElement(tag){return tag==='canvas'?canvas():element()}},
getComputedStyle:()=>({fontWeight:'700',fontSize:'15px',fontFamily:'sans-serif',lineHeight:'22.5px'}),
ResizeObserver:class {constructor(callback){this.callback=callback}observe(){observed=true}disconnect(){observed=false}},
Chart:class {constructor(context,config){this.config=config;this.canvas=context.canvas;rendered.push(this)}resize(width,height){this.resized=[width,height]}destroy(){this.destroyed=true}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const config={type:'bar',data:{labels:['x','y'],datasets:[{data:[1,2],borderColor:'#38bdf8',backgroundColor:'#38bdf899'}]},options:{plugins:{legend:{labels:{color:'#94a3b8'}}},scales:{x:{ticks:{color:'#94a3b8'},grid:{color:'#334155'}},y:{min:-2,max:2,title:{color:'#94a3b8'}}}}};
ctx.originals=frames.map(()=>({config}));ctx.capture=(...args)=>downloads.push(args);ctx.error=(...args)=>errors.push(args);ctx.button=el('gridImageDownload');
vm.runInContext("SELECTED_RESULT={model:'VVI',k:4};profileChartInstances=originals;downloadBlob=capture;showToast=error;",ctx);
el('gridImageTheme').value='dark';el('gridImageResolution').value='2';
async function main(){
  vm.runInContext('saveProfileGridPNG()',ctx);
  assert.equal(downloads.length,0);assert.equal(rendered.length,4);assert.ok(observed);
  assert.match(el('gridImagePreview').style.gridTemplateColumns,/1fr.*1fr/);
  assert.match(el('gridImagePreview').style.gridTemplateRows,/500fr.*600fr/);
  assert.ok(el('gridImageTheme').focused);
  el('gridImageWidth').value=1200;el('gridImageHeight').value=900;
  vm.runInContext('setGridImageSize()',ctx);
  assert.match(el('gridImageSize').textContent,/2400 × 1800 px/);
  const scale=vm.runInContext('gridImageState.previewScale',ctx);
  assert.ok(scale<1);assert.equal(el('gridImageSheet').style.height,'760px');
  vm.runInContext('setGridImageView(false)',ctx);
  assert.equal(vm.runInContext('gridImageState.previewScale',ctx),1);
  assert.equal(el('gridImageWidth').value,1200);assert.equal(el('gridImageHeight').value,900);
  vm.runInContext('setGridImageView(true)',ctx);
  assert.equal(vm.runInContext('gridImageState.previewScale',ctx),scale);
  assert.ok(rendered.every(chart=>chart.resized[0]===360&&chart.resized[1]===350));
  // The bottom-right handle translates screen movement into logical output pixels.
  const handle=el('gridImageResize');
  ctx.pointer={button:0,currentTarget:handle,pointerId:7,clientX:100,clientY:100,preventDefault(){}};
  vm.runInContext('startGridImageResize(pointer)',ctx);
  handle.listeners.get('pointermove')({pointerId:7,clientX:100+100*scale,clientY:100+50*scale});
  assert.equal(el('gridImageWidth').value,1300);assert.equal(el('gridImageHeight').value,950);
  handle.listeners.get('pointercancel')({pointerId:7});assert.equal(handle.listeners.size,0);
  const dividers=el('gridImageDividers').children;assert.equal(dividers.length,2);
  dividers[0].listeners.get('keydown')({key:'ArrowRight',preventDefault(){}});
  assert.ok(Math.abs(vm.runInContext('gridImageState.columnWidths[0]',ctx)-1.1)<1e-12);
  vm.runInContext("changeGridImageTrack('rows',0,.7)",ctx);
  assert.ok(Math.abs(vm.runInContext('gridImageState.rows[0]/(gridImageState.rows[0]+gridImageState.rows[1])',ctx)-.7)<1e-12);
  vm.runInContext('resetGridImageTracks()',ctx);
  assert.equal(vm.runInContext('gridImageState.rows[0]',ctx),1);
  el('gridImageWidth').value=1200;el('gridImageHeight').value=900;vm.runInContext('setGridImageSize()',ctx);
  // Simulate transformed DOM rects: PNG composition must undo preview scaling.
  const screenRect=r=>{const s=Number(el('gridImageStage').style.transform.match(/scale\((.*?)\)/)[1]);return rect(100+r.left*s,200+r.top*s,r.width*s,r.height*s)};
  el('gridImageStage').getBoundingClientRect=()=>screenRect(rect(0,0,1200,900));
  el('gridImagePreview').children.forEach((card,index)=>{
    const left=(index%2)*600,top=Math.floor(index/2)*450;
    card.getBoundingClientRect=()=>screenRect(rect(left,top,588,438));
    const oldQuery=card.querySelector.bind(card);
    card.querySelector=selector=>{
      if(selector==='h4') return {getBoundingClientRect:()=>screenRect(rect(left+12,top+12,560,24))};
      if(selector==='canvas'){const plot=oldQuery(selector);plot.getBoundingClientRect=()=>screenRect(rect(left+12,top+60,560,360));return plot;}
      return oldQuery(selector);
    };
  });
  for(const ratio of [1,2,3,4]){
    el('gridImageResolution').value=String(ratio);const before=rendered.length;
    await vm.runInContext('downloadGridImagePNG(button)',ctx);
    const output=canvases.at(-5);
    assert.equal(output.width,1200*ratio);assert.equal(output.height,900*ratio);
    assert.equal(rendered.length-before,4);
    assert.ok(rendered.slice(before).every(chart=>chart.config.options.devicePixelRatio===ratio&&!chart.config.options.responsive&&chart.destroyed));
    assert.ok(Math.abs(draws.at(-4)[1]-12)<1e-9);assert.ok(Math.abs(draws.at(-4)[2]-60)<1e-9);
    assert.ok(Math.abs(draws.at(-4)[3]-560)<1e-9);
  }
  assert.equal(downloads.length,4);assert.equal(draws.length,16);assert.equal(errors.length,0);
  el('gridImageTheme').value='light';vm.runInContext('refreshGridImagePreview()',ctx);
  const light=rendered.at(-1).config;
  assert.equal(light.options.scales.x.ticks.color,'#334155');assert.equal(light.options.scales.y.min,-2);assert.equal(light.options.scales.y.max,2);
  assert.equal(light.data.datasets[0].borderColor,'#0284c7');assert.equal(light.data.datasets[0].backgroundColor,'#0284c799');
  assert.equal(config.data.datasets[0].borderColor,'#38bdf8');assert.equal(config.options.scales.x.ticks.color,'#94a3b8');
  await vm.runInContext('downloadGridImagePNG(button)',ctx);assert.match(downloads.at(-1)[1],/light_4800x3600/);
  fail=true;await vm.runInContext('downloadGridImagePNG(button)',ctx);assert.equal(errors.length,1);assert.equal(ctx.button.disabled,false);
  fail=false;el('gridImageStage').style.height='8000px';el('gridImageStage').style.width='8000px';
  vm.runInContext('updateGridImageSize()',ctx);assert.equal(ctx.button.disabled,true);
  const count=downloads.length;await vm.runInContext('downloadGridImagePNG(button)',ctx);assert.equal(downloads.length,count);
  vm.runInContext('closeGridImagePreview()',ctx);assert.equal(observed,false);assert.equal(el('gridImagePreview').children.length,0);assert.ok(el('saveProfileGridPNG').focused);
  assert.ok(rendered.every(chart=>chart.destroyed));
  console.log('PASS: full-fit/scroll view, scaled pointer resize/cancel, internal row/column controls, logical plot sizing, unscaled PNG geometry, 1–4x rendering, theme isolation, lifecycle and export guards (DOM/Chart/canvas mocked)');
}
main().catch(error=>{console.error(error);process.exitCode=1});

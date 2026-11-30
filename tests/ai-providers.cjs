const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const elements=new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id,{value:'',tagName:'INPUT',dataset:{},options:[],children:[],style:{},addEventListener(){},classList:{add(){},remove(){},toggle(){}},appendChild(o){this.options.push(o);this.children.push(o)}});
  return elements.get(id);
}
let calls=[], responder;
const storage=new Map();
const ctx=vm.createContext({console,URL,AbortController,Blob,Uint8Array,atob,setTimeout,clearTimeout,location:{protocol:'http:',hostname:'127.0.0.1'},
  document:{getElementById:el,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({})},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  fetch:async(url,options={})=>{calls.push({url,...options});return responder(url,options)}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=code=>vm.runInContext(code,ctx);
const response=(data,status=200)=>({ok:status<300,status,text:async()=>JSON.stringify(data),json:async()=>data});
async function main(){
  assert.equal(run("normalizeAIBase('http://localhost:1234///','lmstudio')"),'http://localhost:1234/v1');
  assert.equal(run("normalizeAIBase('http://localhost:13305/api/v1/models/','lemonade')"),'http://localhost:13305/api/v1');
  assert.throws(()=>run("normalizeAIBase('javascript:alert(1)','lmstudio')"));
  assert.equal(run("normalizeAIBase('http://localhost:1234/api/v1','lmstudio')"),'http://localhost:1234/v1');
  assert.equal(run("extractModelNames({data:[{id:'music',labels:['audio-generation']},{id:'image',recipe:'sd-cpp'},{id:'embed',type:'embedding'},{id:'missing',downloaded:false},{id:'chat',labels:['chat']}] }).join(',')"),'chat');
  for (const provider of ['lemonade','lmstudio']) {
    el(provider+'Url').value=provider==='lemonade'?'http://localhost:13305/api/v1':'http://localhost:1234/v1';
    el(provider+'Model').value='stale-model'; el(provider+'Key').value='test-key'; el(provider+'Style').value='academic';
    calls=[];
    responder=(_,o)=>response(o.method==='GET'?{data:[{id:'actual-model'}]}:{choices:[{message:{content:'OK'}}]});
    await run(`testLocalAI('${provider}')`);
    assert.match(el(provider+'TestStatus').textContent,/연결·생성 성공/);
    assert.equal(calls.length,2); assert.equal(el(provider+'Model').value,'actual-model');
    assert.equal(calls[0].headers.Authorization,'Bearer test-key');
    assert.equal(calls[0].url,'/__ai');
    assert.equal(JSON.parse(calls[1].body).model,'actual-model');
  }
  // Test native-like schema and Lemonade alias fallback only for route mismatches.
  calls=[];responder=(_,o)=>o.headers['X-LPA-Target'].endsWith('/api/v1/models')?response({},404):response(o.method==='GET'?{models:[{key:'local-model',type:'llm'}]}:{choices:[{message:{content:'OK'}}]});
  await run("testLemonade()");assert.equal(el('lemonadeUrl').value,'http://localhost:13305/v1');
  responder=()=>response({error:'Unauthorized'},401);calls=[];
  await run('testLemonade()');assert.equal(calls.length,1);assert.match(el('lemonadeTestStatus').textContent,/401/);
  responder=()=>response({data:[]});await run('testLmstudio()');assert.match(el('lmstudioTestStatus').textContent,/사용 가능한 모델이 없습니다/);
  responder=(_,o)=>response(o.method==='GET'?{data:[{id:'m'}]}:{error:'load failed'},o.method==='GET'?200:500);
  await run('testLmstudio()');assert.match(el('lmstudioTestStatus').textContent,/500/);
  el('aistudioStyle').value='academic';el('aistudioModel').value='example';
  run("switchProvider('lemonade');saveSettings()");
  const saved=JSON.parse(storage.get('lpa_ai_config'));assert.equal(saved.lemonadeStyle,'academic');assert.equal(saved.lmstudioStyle,'academic');
  assert.ok(!('lemonadeUseProxy' in saved));
  responder=()=>response({choices:[{message:{content:'분석 결과이다.'}}]}); calls=[];
  el('lemonadeUrl').value='http://localhost:9999/v1'; // Unsaved inputs must not alter generation.
  await run("callAI('분석하라')");assert.ok(!calls[0].headers['X-LPA-Target'].includes('9999'));
  assert.match(JSON.parse(calls[0].body).messages[0].content,/학술/);
  run("AI_CONFIG.lemonadeStyle='original'");calls=[];await run("callAI('분석하라')");assert.equal(JSON.parse(calls[0].body).messages[0].content,'분석하라');
  responder=()=>response({candidates:[{content:{parts:[{text:'학술 보고서이다.'}]}}]});
  run("AI_CONFIG={provider:'aistudio',aistudioKey:'test',aistudioModel:'example'}");calls=[];
  await run("callAI('test')");assert.match(JSON.parse(calls[0].body).systemInstruction.parts[0].text,/학술/);
  run("AI_CONFIG.aistudioStyle='original'");calls=[];await run("callAI('test')");assert.ok(!JSON.parse(calls[0].body).systemInstruction);
  ctx.location.protocol='file:';responder=()=>response({data:[]});calls=[];
  await run("localAIRequest({base:'http://localhost:1234/v1',key:''},'/models')");
  assert.equal(calls[0].url,'http://localhost:1234/v1/models');assert.ok(!calls[0].headers.Authorization);
  ctx.location.protocol='https:';calls=[];
  await run('refreshLocalLauncher()');assert.equal(calls.length,0);assert.equal(el('openLauncherFolder').hidden,true);
  run('downloadBlob=(blob,name)=>{downloadedBlob=blob;downloadedName=name;}');
  await run('downloadLocalLauncher()');
  assert.equal(run('downloadedName'),'LPA_local_AI.zip');
  assert.equal(Buffer.from(await run('downloadedBlob.arrayBuffer()')).subarray(0,2).toString(),'PK');
  assert.match(el('launcherStatus').textContent,/압축을 푼 뒤/);
  ctx.location.protocol='http:';
  responder=()=>response({app:'lpa-local-ai',folder:'C:/LPA',canOpenFolder:true});
  await run('refreshLocalLauncher()');assert.equal(el('openLauncherFolder').hidden,false);
  responder=()=>response({ok:true});calls=[];await run('openLauncherFolder()');
  assert.equal(calls[0].method,'POST');assert.equal(calls[0].headers['X-LPA-Action'],'open-launcher-folder');
  for(const provider of ['aistudio','lemonade','lmstudio']) {
    run(`AI_CONFIG={provider:'${provider}',${provider}Key:'test',${provider}Model:'test',${provider}Url:'http://localhost:1234/v1'}`);
    ctx.controller=new AbortController();calls=[];
    responder=(_,options)=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{const e=new Error('cancel');e.name='AbortError';reject(e)},{once:true}));
    const request=run("callAI('cancel me',{signal:controller.signal})");
    ctx.controller.abort();await assert.rejects(request,error=>error.name==='AbortError');
    assert.equal(calls[0].signal.aborted,true);
  }
  console.log('PASS: provider discovery/generation, authentication, alias fallback, empty models, HTTP errors, saved settings isolation, per-provider academic/original prompts, direct transport; cancellation reaches AI Studio and both local providers');
}
main().catch(e=>{console.error(e);process.exitCode=1});

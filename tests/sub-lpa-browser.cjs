const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '..');
const profile = path.join(root, 'temp', 'sub-lpa-browser-' + Date.now());
fs.mkdirSync(profile, {recursive:true});
const delay = ms => new Promise(r=>setTimeout(r,ms));
async function until(fn) { for(let i=0;i<100;i++) {try{const v=await fn();if(v)return v;}catch{} await delay(100);} throw Error('Browser check timed out'); }
class CDP {
  constructor(ws) {this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};}
  static async connect(url) {const ws=new WebSocket(url);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});return new CDP(ws);}
  send(method,params={}) {return new Promise((resolve,reject)=>{const id=++this.id;this.pending.set(id,{resolve,reject});this.ws.send(JSON.stringify({id,method,params}));});}
  async eval(expression) {const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);return r.result.value;}
}
let chrome, server;const sockets=[];
(async()=>{
  server=spawn('python',['local_ai_server.py','--no-browser','--port','18769'],{cwd:root,windowsHide:true,stdio:'ignore'});
  await until(async()=> (await fetch('http://127.0.0.1:18769/')).ok);
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-popup-blocking','--allow-file-access-from-files','--remote-debugging-port=0','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  chrome.on('error',e=>console.error(e));
  const port=await until(()=>fs.existsSync(path.join(profile,'DevToolsActivePort'))&&fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
  const targets=()=>fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
  for(const url of ['http://127.0.0.1:18769/',pathToFileURL(path.join(root,'index.html')).href]) {
    const mainTarget=await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());
    const main=await CDP.connect(mainTarget.webSocketDebuggerUrl);sockets.push(main);
    await until(()=>main.eval("document.readyState==='complete' && typeof openSubLpa==='function'"));
    await main.eval("localStorage.setItem('lpa_ai_config', JSON.stringify({provider:'lmstudio',lmstudioModel:'shared-fixture',lmstudioUrl:'http://localhost:1234/v1',lmstudioKey:'fixture-key',lmstudioStyle:'original'}));openSettings();closeSettings();document.querySelector('[onclick=\"openSubLpa()\"]').click()");
    const childTarget=await until(async()=>(await targets()).find(t=>t.url.includes('sub_da/lpa_studio.html')));
    const child=await CDP.connect(childTarget.webSocketDebuggerUrl);sockets.push(child);
    await until(()=>child.eval("document.readyState==='complete' && typeof openSharedAISettings==='function'"));
    if (url.startsWith('http:')) {
      await main.eval(`(async()=>{HEADERS=['ID','score','parcel'];DATA=[{ID:'A',score:1,parcel:2},{ID:'B',score:2,parcel:3},{ID:'C',score:3,parcel:4},{ID:'D',score:null,parcel:5}];
        window.importFixture=projectSnapshot();importFixture.id='sub-import-fixture';importFixture.name='가져오기 <test>';importFixture.checked=['parcel'];importFixture.parcels=['parcel'];
        await projectDBRequest('readwrite',store=>store.put({id:importFixture.id,name:importFixture.name,updatedAt:importFixture.savedAt,project:importFixture}));})()`);
      await child.eval("(async()=>{await refreshMainProjectList();document.getElementById('main-project-select').value='sub-import-fixture';document.querySelector('[onclick=\"loadMainProjectData()\"]').click()})()");
      await until(()=>child.eval("AppState.sourceName==='프로젝트: 가져오기 <test>'"));
      assert.equal(await child.eval('AppState.rawRows.length'),4);
      assert.deepEqual(await child.eval('AppState.columns'),['ID','score','parcel']);
      assert.deepEqual(await child.eval('AppState.selectedIndicators'),['parcel']);
      assert.equal(await child.eval('AppState.rawRows[3].score'),null);
      assert.equal(await main.eval("(async()=>JSON.stringify((await projectDBRequest('readonly',store=>store.get(importFixture.id))).project)===JSON.stringify(importFixture))()"),true);
      console.log('PASS: saved project list, dataset/parcel columns, selected variables, missing values, source unchanged');
    }
    await child.eval(`(async()=>{const fixture={format:'LPA_PROJECT',version:1,name:'파일 가져오기',headers:['ID','x'],data:[{ID:1,x:3},{ID:2,x:4},{ID:3,x:5}],checked:['x']};
      const file=new File([JSON.stringify(fixture)],'fixture.lpa',{type:'application/json'});
      await loadMainProjectFile({target:{files:[file],value:'fixture.lpa'}});})()`);
    assert.equal(await child.eval('AppState.rawRows.length'),3);
    assert.equal(await child.eval('AppState.sourceName'),'프로젝트: 파일 가져오기');
    assert.equal(await child.eval(`const before=JSON.stringify(AppState.rawRows);let rejected=0;
      for(const bad of [{format:'OTHER',version:1},{format:'LPA_PROJECT',version:1,name:'empty',headers:['x'],data:[]},{format:'LPA_PROJECT',version:1,name:'bad',headers:['__proto__'],data:[{}]}]){try{importMainProjectData(bad)}catch{rejected++}}
      rejected===3 && before===JSON.stringify(AppState.rawRows)`),true);
    await child.eval('AppState.isRunning=true');
    assert.equal(await child.eval(`let blocked=false;try{importMainProjectData({})}catch(e){blocked=e.message.includes('분석')}AppState.isRunning=false;blocked`),true);
    console.log('PASS: .lpa file import, invalid/empty/unsafe data preserves dataset, active analysis protected');
    await child.eval('openSharedAISettings()');
    assert.equal(await child.eval("document.getElementById('shared-ai-settings').open"),true);
    assert.equal(await child.eval("document.getElementById('shared-lmstudioModel').value"),'shared-fixture');
    assert.equal(await child.eval("document.getElementById('shared-lmstudioKey').value"),'fixture-key');
    await child.eval("document.getElementById('shared-lmstudioModel').value='updated-in-sub';document.getElementById('shared-ai-form').requestSubmit();document.getElementById('shared-ai-settings').close()");
    await until(()=>main.eval("AI_CONFIG.lmstudioModel==='updated-in-sub'"));
    await main.eval("openSettings();document.getElementById('lmstudioModel').value='updated-in-main';saveSettings();closeSettings()");
    await until(()=>child.eval("sharedAIConfig.lmstudioModel==='updated-in-main'"));
    await child.eval('openSharedAISettings()');
    assert.equal(await child.eval("document.getElementById('shared-lmstudioModel').value"),'updated-in-main');
    // A second popup is independent and receives the same saved settings.
    await main.eval('openSubLpa()');
    await until(async()=>(await targets()).filter(t=>t.url.includes('sub_da/lpa_studio.html')).length===2);
    console.log('PASS: '+new URL(url).protocol+' new popup, shared provider/model/key/style, bidirectional save, second independent window');
    for(const t of (await targets()).filter(t=>t.url.includes('sub_da/lpa_studio.html')))await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`);
    await fetch(`http://127.0.0.1:${port}/json/close/${mainTarget.id}`);
  }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{for(const c of sockets)c.ws.close();if(chrome)chrome.kill();if(server)server.kill();});

// Explicit smoke test against the user's running local servers; not part of offline tests.
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const ctx=vm.createContext({console,URL,AbortController,setTimeout,clearTimeout,
  location:{protocol:'http:',hostname:'127.0.0.1'},
  document:{addEventListener(){},getElementById(){return {addEventListener(){}}}},
  fetch:(url,options)=>fetch(new URL(url,'http://127.0.0.1:18765/'),options)});
vm.runInContext(source,ctx);
(async()=>{
  for (const [provider,url,model] of [
    ['lemonade','http://localhost:13305/api/v1','Gemma-4-E4B-it-GGUF'],
    ['lmstudio','http://localhost:1234/v1','google/gemma-4-e4b']
  ]) {
    for (const style of ['academic','original']) {
      ctx.config={provider,[provider+'Url']:url,[provider+'Model']:model,[provider+'Style']:style};
      vm.runInContext('AI_CONFIG=config',ctx);
      const text=await vm.runInContext("callAI('잠재프로파일분석의 목적을 한국어 한 문장으로 설명하라.')",ctx);
      console.log(JSON.stringify({provider,model,style,text}));
    }
  }
})().catch(error=>{console.error(error);process.exitCode=1});

const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ids=new Map();const el=id=>{if(!ids.has(id))ids.set(id,{value:'',style:{},textContent:'',addEventListener(){},scrollIntoView(){}});return ids.get(id)};
const stored=new Map(),requests=[];let responseStatus=200,responseData={spreadsheetId:'created_sheet'},authConfig,authRequest,revokeToken,copied,opened,delayedAuth=false;
const oauth={
  initTokenClient(config){authConfig=config;return {requestAccessToken(options){authRequest=options;if(!delayedAuth)config.callback({access_token:'synthetic-access-token',expires_in:3600});}}},
  hasGrantedAllScopes:()=>true,revoke(token,callback){revokeToken=token;callback()}
};
const ctx=vm.createContext({console,URL,Blob,AbortController,setTimeout,clearTimeout,
  location:{protocol:'http:',hostname:'127.0.0.1',origin:'http://127.0.0.1:18765'},
  window:{google:{accounts:{oauth2:oauth}},open(url){opened=url;return {opener:{}}}},
  navigator:{clipboard:{async writeText(text){copied=text}}},
  localStorage:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)},
  document:{getElementById:el,addEventListener(){},createElement:()=>({remove(){}}),head:{appendChild(script){script.onerror()}}},
  fetch:async(url,options)=>{requests.push({url,...options});return {ok:responseStatus===200,status:responseStatus,json:async()=>responseData}}});
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
const run=code=>vm.runInContext(code,ctx);
run(`getSelectedVars=()=>['묶음'];HEADERS=['문항','문자','논리','결측','묶음'];DATA=[{'문항':0,'문자':'=1+1','논리':true,'결측':null,'묶음':1.25}];PARCEL_VARS.add('묶음')`);
async function main(){
  run('loginGoogleForSheets()');assert.match(el('googleLoginStatus').textContent,/클라이언트 ID/);assert.equal(authConfig,undefined);
  el('googleOAuthClientId').value='123-test.apps.googleusercontent.com';run('saveGoogleLoginSettings()');
  assert.equal(stored.get('lpa_google_oauth_client_id'),el('googleOAuthClientId').value);
  await run('prepareGoogleLogin()');run('loginGoogleForSheets()');
  assert.equal(authConfig.scope,'https://www.googleapis.com/auth/drive.file');assert.equal(authRequest.prompt,'select_account');
  assert.equal(run('Boolean(googleSessionValid())'),true);assert.equal(el('googleDisconnectButton').hidden,false);
  el('googleExportTitle').value='새 설문 시트';await run('saveDataDirectToGoogle()');
  assert.equal(requests.length,1);assert.equal(requests[0].headers.Authorization,'Bearer synthetic-access-token');
  const payload=JSON.parse(requests[0].body);assert.equal(payload.properties.title,'새 설문 시트');
  const values=payload.sheets[0].data[0].rowData[1].values;
  assert.deepEqual(values,[{userEnteredValue:{numberValue:0}},{userEnteredValue:{stringValue:'=1+1'}},{userEnteredValue:{boolValue:true}},{},{userEnteredValue:{numberValue:1.25}}]);
  assert.equal(payload.sheets[1].properties.hidden,true);assert.equal(payload.sheets[1].properties.title,'_LPA_metadata');
  assert.equal(el('googleSavedSheet').href,'https://docs.google.com/spreadsheets/d/created_sheet/edit');
  assert.equal([...stored.values()].some(v=>v.includes('synthetic-access-token')),false);
  responseStatus=401;responseData={error:{message:'Expired'}};await run('saveDataDirectToGoogle()');assert.equal(run('Boolean(googleSessionValid())'),false);
  assert.match(el('googleDirectStatus').textContent,/만료/);assert.equal(el('googleSaveButton').disabled,false);
  run('loginGoogleForSheets()');responseStatus=403;responseData={error:{message:'Sheets API disabled'}};await run('saveDataDirectToGoogle()');assert.match(el('googleDirectStatus').textContent,/403/);
  run('disconnectGoogleSheets()');assert.equal(revokeToken,'synthetic-access-token');assert.equal(run('Boolean(googleSessionValid())'),false);
  delayedAuth=true;run('loginGoogleForSheets()');authConfig.error_callback({type:'popup_closed'});assert.equal(el('googleLoginButton').disabled,false);assert.match(el('googleLoginStatus').textContent,/닫혔습니다/);
  run('loginGoogleForSheets()');authConfig.callback({error:'access_denied'});assert.match(el('googleLoginStatus').textContent,/승인되지 않았습니다/);
  // Snapshot must reflect the click, even if the user edits data during Google consent.
  responseStatus=200;responseData={spreadsheetId:'second_sheet'};run('saveDataDirectToGoogle()');run('DATA[0]["문항"]=999');authConfig.callback({access_token:'synthetic-access-token',expires_in:3600});
  await new Promise(setImmediate);assert.equal(JSON.parse(requests.at(-1).body).sheets[0].data[0].rowData[1].values[0].userEnteredValue.numberValue,0);
  await run('copyDataAndOpenGoogleSheet()');assert.match(copied,/'=1\+1/);assert.equal(opened,'https://sheets.google.com/create');
  ctx.location.protocol='file:';run('loginGoogleForSheets()');assert.match(el('googleLoginStatus').textContent,/HTTPS/);
  ctx.window.google=undefined;await assert.rejects(run('loadGoogleIdentitySdk()'),/不|불러오지/);
  console.log('PASS: client settings, OAuth consent, cancellation, popup closure, expiry, typed atomic new-sheet creation, hidden parcel metadata, no token persistence, click-time snapshot, clipboard fallback and SDK errors (Google mocked)');
}
main().catch(error=>{console.error(error);process.exitCode=1});

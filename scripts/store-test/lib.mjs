// Stand-in voice providers and a headless Chromium for testing the unpacked store zip. No real keys, no outside traffic, no sound.
// Ports: AUDIBLY_HTTPS_PORT (8443) and AUDIBLY_HTTP_PORT (8080). Give each script its own pair to run several at once (run.mjs does).
// Needs: openssl on PATH, a Playwright Chromium, and playwright-core (PLAYWRIGHT_FROM = a folder whose node_modules has it).
import {createRequire} from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import https from 'https'; import http from 'http'; import crypto from 'crypto'; import {execFileSync} from 'child_process';
const here=path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1'));
export const {chromium}=createRequire((process.env.PLAYWRIGHT_FROM||process.cwd())+'/package.json')('playwright-core');
const HTTPS=Number(process.env.AUDIBLY_HTTPS_PORT)||8443,HTTP=Number(process.env.AUDIBLY_HTTP_PORT)||8080; export const PAGE=`http://localhost:${HTTP}/`, LOCAL=`http://localhost:${HTTP}/v1`, SERVER='https://voice.example/v1';
// server: how the user's own speech server behaves
export const reqs=[]; export const sim={limitsDown:false,server:{key:'',models:['my-model'],voices:['robin','wren'],redirect:''}}; const mp3=fs.readFileSync(here+'/tone.mp3');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'); const hm=(k,s)=>crypto.createHmac('sha256',k).update(s).digest();
export const AK='AKIATESTTESTTESTTEST', SK='fake-secret-for-local-test', GK='TEST-GOOGLE-KEY', OK='sk-test-local';
function sigOk(q,body){const a=q.headers.authorization||''; const m=a.match(/Credential=([^/]+)\/(\d+)\/([^/]+)\/polly\/aws4_request, SignedHeaders=([^,]+), Signature=(\w+)/); if(!m||m[1]!==AK) return false;
 const [p,qs='']=q.url.split('?'); const ch=m[4].split(';').map(h=>`${h}:${q.headers[h]}\n`).join('');
 const canon=[q.method,p,qs,ch,m[4],sha(body)].join('\n'); const sts=['AWS4-HMAC-SHA256',q.headers['x-amz-date'],`${m[2]}/${m[3]}/polly/aws4_request`,sha(canon)].join('\n');
 const k=hm(hm(hm(hm('AWS4'+SK,m[2]),m[3]),'polly'),'aws4_request'); return crypto.createHmac('sha256',k).update(sts).digest('hex')===m[5];}
function tempCert(){const d=fs.mkdtempSync(path.join(os.tmpdir(),'aud-cert-')),k=d+'/k.pem',c=d+'/c.pem';execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',k,'-out',c,'-days','2','-subj','/CN=audibly-test'],{stdio:'ignore',env:{...process.env,MSYS_NO_PATHCONV:'1'}});const o={key:fs.readFileSync(k),cert:fs.readFileSync(c)};fs.rmSync(d,{recursive:true});return o;}
// The user's own server: any host ending in .example, and http://localhost
function ownServer(q,r,u,body,rec){ const s=sim.server,j=(c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))}; rec.own=true;
 if(s.redirect){r.writeHead(307,{location:s.redirect+u,'access-control-allow-origin':'*'});return r.end();}
 if(s.key&&q.headers.authorization!=='Bearer '+s.key) return j(401,{error:{message:'bad key'}});
 if(u.endsWith('/models')) return s.models?j(200,{data:s.models.map(id=>({id}))}):j(404,{}); if(u.endsWith('/audio/voices')) return s.voices?j(200,{voices:s.voices}):j(404,{});
 if(!u.endsWith('/audio/speech')) return j(404,{}); if(s.voices&&!s.voices.includes(JSON.parse(body).voice)) return j(400,{error:{message:'unknown voice'}}); r.writeHead(200,{'content-type':'audio/mpeg'}); r.end(mp3); }
export function servers(){
 const s=https.createServer({...tempCert()},(q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{
  const h=q.headers.host,u=q.url.split('?')[0]; const rec={host:h,method:q.method,path:u,body:b,all:q.url+JSON.stringify(q.headers)+b}; reqs.push(rec);
  const j=(c,o,x={})=>{r.writeHead(c,{'content-type':'application/json',...x});r.end(JSON.stringify(o))};
  if(h==='texttospeech.googleapis.com'){ const good=new URL('https://x'+q.url).searchParams.get('key')===GK; rec.good=good;
   if(!good) return j(400,{error:{message:'API key not valid. Please pass a valid API key.'}});
   if(u==='/v1/voices'&&process.env.FULL) return j(200,{voices:JSON.parse(process.env.FULL)});
   if(u==='/v1/voices') return j(200,{voices:['en-US-Standard-C','en-US-Neural2-F','en-GB-Neural2-A','en-US-Wavenet-D','en-US-Chirp3-HD-Zephyr'].map(n=>({name:n,languageCodes:[n.slice(0,5)],ssmlGender:'FEMALE'}))});
   return j(200,{audioContent:mp3.toString('base64')}); }
  const cors={'access-control-allow-origin':'*'};
  if(h==='raw.githubusercontent.com') return sim.limitsDown?j(500,{},cors):j(200,JSON.parse(fs.readFileSync(here+'/../../free-tier-limits.json','utf8')),cors);
  if(/^polly\./.test(h)){ if(q.method==='OPTIONS'){r.writeHead(200,{...cors,'access-control-allow-headers':'authorization,content-type,x-amz-date','access-control-allow-methods':'GET,POST'});return r.end();}
   rec.sig=sigOk(q,b); if(!rec.sig) return j(403,{message:'The request signature we calculated does not match'},cors);
   if(u==='/v1/voices') return j(200,{Voices:[{Id:'Joanna',LanguageCode:'en-US',Gender:'Female',SupportedEngines:['neural','standard']},{Id:'Ruth',LanguageCode:'en-US',Gender:'Female',SupportedEngines:['generative']},{Id:'Amy',LanguageCode:'en-GB',Gender:'Female',SupportedEngines:['standard']}]},cors);
   r.writeHead(200,{...cors,'content-type':'audio/mpeg'}); return r.end(mp3); }
  if(h.endsWith('.example')) return ownServer(q,r,u,b,rec);
  if(h==='api.openai.com'){ // only so that the old 1.1.1 package can be set up; 1.1.2 must never come here
    if(q.headers.authorization!=='Bearer '+OK) return j(401,{error:{message:'bad key'}}); if(u==='/v1/models') return j(200,{data:[{id:'tts-1'}]}); r.writeHead(200,{'content-type':'audio/mpeg'}); return r.end(mp3); }
  if(h==='console.cloud.google.com'){ r.writeHead(200,{'content-type':'text/html'}); return r.end('<title>stand-in console</title><h1>stand-in</h1>'); }
  j(404,{});});}).listen(HTTPS);
 const w=http.createServer((q,r)=>{ if(q.url.startsWith('/v1/')){let b='';q.on('data',d=>b+=d);q.on('end',()=>{const u=q.url.split('?')[0],rec={host:q.headers.host,method:q.method,path:u,body:b,all:q.url+JSON.stringify(q.headers)+b};reqs.push(rec);ownServer(q,r,u,b,rec);});return;} r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(fs.readFileSync(here+'/page.html'));}).listen(HTTP);
 return ()=>{s.close();w.close();s.closeAllConnections();w.closeAllConnections();};
}
// PART=1 or 2 (server.mjs: 1 to 5) runs one part of regress.mjs or server.mjs; without it all parts run
export const part=n=>!process.env.PART||Number(process.env.PART)===n;
export const newProfile=()=>fs.mkdtempSync(path.join(os.tmpdir(),'aud-')); export const dropProfile=p=>fs.rmSync(p,{recursive:true,force:true,maxRetries:20,retryDelay:300});
export async function launch(ext,opts={},prof=newProfile(),keep=false){
 const c=await chromium.launchPersistentContext(prof,{executablePath:process.env.CHROMIUM_EXE||process.env.LOCALAPPDATA+'/ms-playwright/chromium-1223/chrome-win64/chrome.exe',headless:true,viewport:{width:1280,height:800},ignoreHTTPSErrors:true,...opts,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`,'--mute-audio','--ignore-certificate-errors','--enable-unsafe-extension-debugging',`--host-resolver-rules=MAP * 127.0.0.1:${HTTPS}, EXCLUDE localhost`]});
 const sw=c.serviceWorkers()[0]||await c.waitForEvent('serviceworker',{timeout:15000}); return {c,sw,id:new URL(sw.url()).host,end:async()=>{await c.close();if(!keep)dropProfile(prof);}}; }

// Chrome's permission question cannot be clicked in a headless browser. This stands for "Allow" given earlier: Chrome then grants exactly the host the extension asks for.
export async function allow(c,id,...hosts){const x=await c.newPage();await x.goto('chrome://extensions');for(const h of hosts)await x.evaluate(([id,h])=>new Promise(r=>chrome.developerPrivate.addHostPermission(id,h,()=>r(chrome.runtime.lastError?.message))),[id,h]);await x.close();}
export async function connectServer(setup,{address=SERVER,key='',voice='robin',model='',limit=''}={}){await setup.click('.provider-card[data-provider=server]');await setup.fill('#serverAddressInput',address);await setup.fill('#serverKeyInput',key);await setup.fill('#serverVoiceInput',voice);await setup.fill('#serverModelInput',model);await setup.fill('#serverLimitInput',String(limit));await setup.click('#saveServerBtn');for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,100));const t=(await setup.textContent('#serverStatusMsg')).trim();if(t&&!/Checking|New address/.test(t))return t;}return 'no answer';}

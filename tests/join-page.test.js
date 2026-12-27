// 加入頁＋從連結打開 App 的測試（不在 App 裡執行）。執行方式：npm i --no-save jsdom@24 fake-indexeddb ; node tests/join-page.test.js
const {JSDOM,VirtualConsole}=require('jsdom'),{IDBFactory,IDBKeyRange}=require('fake-indexeddb'),{webcrypto}=require('crypto'),fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),nap=ms=>new Promise(r=>setTimeout(r,ms));let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log(c?'PASS':'FAIL',m)};
const b64=s=>Buffer.from(s).toString('base64url'),code=b64(JSON.stringify({u:'https://demo-test.firebasedatabase.app',r:'a'.repeat(32),k:'k'.repeat(43)}));
const AND='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36',IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const page=(ua,url)=>{const d=new JSDOM(R('join/index.html'),{runScripts:'dangerously',url,beforeParse(w){Object.defineProperty(w.navigator,'userAgent',{value:ua})}});return d.window.document};
async function app({launch,stored}={}){const errs=[],vc=new VirtualConsole(),L={};vc.on('jsdomError',e=>errs.push(e.message));const pref={};
 const d=new JSDOM(R('www/index.html'),{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc,beforeParse(w){w.indexedDB=new IDBFactory();w.IDBKeyRange=IDBKeyRange;Object.defineProperty(w,'crypto',{value:webcrypto});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.fetch=()=>Promise.reject(new Error('offline'));w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};if(stored)w.localStorage.setItem('mp2',stored);
  w.Capacitor={isNativePlatform:()=>true,Plugins:{Preferences:{get:async({key})=>({value:pref[key]||null}),set:async({key,value})=>{pref[key]=value},remove:async({key})=>{delete pref[key]}},App:{addListener:(n,f)=>{L[n]=f},getLaunchUrl:async()=>launch?{url:launch}:undefined}}}}});
 for(let i=0;i<80&&!d.window.__rendered;i++)await nap(30);await nap(150);return{w:d.window,ev:c=>d.window.eval(c),errs,L,pane:()=>d.window.document.getElementById('md').classList.contains('show')&&d.window.document.getElementById('sh').textContent}}
(async()=>{
 const base='https://x.github.io/money-app-for-my/?openExternalBrowser=1#j='+code,d=page(AND,base),h=d.getElementById('go').getAttribute('href');
 const m=/^intent:\/\/(join\?c=[\w-]+)#Intent;scheme=(\w+);package=([\w.]+);S\.browser_fallback_url=([^;]+);end$/.exec(h);ok(m&&m[2]=='moneyapp'&&m[3]==JSON.parse(R('capacitor.config.json')).appId,'button opens this App');
 const url=m[2]+'://'+m[1],back=decodeURIComponent(m[4]);ok(back.endsWith('#j='+code)&&/no=1/.test(back),'no App: comes back with the code kept');ok(/沒有打開 App/.test(page(AND,back).body.textContent),'and says to install');
 ok(page(IOS,base).getElementById('ok').hidden&&page(AND,'https://x.github.io/money-app-for-my/').getElementById('ok').hidden,'iPhone and broken links get a plain explanation');
 ok(page(AND,'https://x.github.io/money-app-for-my/#j="><img src=x>'+code).querySelector('img')===null,'odd links are not put into the page');
 const src=R('join/index.html');ok(!/<script src|fetch\(|localStorage|sessionStorage|cookie/.test(src)&&/default-src 'none'/.test(src),'page stores nothing and contacts nobody');
 const a=await app({launch:url});ok(/用邀請加入/.test(a.pane())&&a.w.document.getElementById('gjl').value=='#j='+code,'App started by the link: join screen with the code filled in');ok(a.ev(`gParse($("gjl").value).r`)=='a'.repeat(32),'code readable');
 const b=await app();ok(!b.pane(),'normal start: nothing opens');b.ev('openAdd();gSplit()');b.L.appUrlOpen({url});await nap(60);ok(b.w.document.getElementById('gjl')&&b.w.document.getElementById('pkv').style.display=='none','App already open: link brings up the join screen');
 b.ev('closeM()');await nap(400);for(const u of ['moneyapp://join?c=<img>','https://evil.example/?c='+code,'moneyapp://other?c='+code,null])b.L.appUrlOpen({url:u});await nap(60);ok(!b.pane(),'other links ignored');
 const D=JSON.parse(a.ev('JSON.stringify(D)'));D.grp=[{id:'g1g1',me:'m1m1',r:'a'.repeat(32),k:'k'.repeat(43),db:'https://demo-test.firebasedatabase.app',c:0,q:[],pa:{},s:{i:{g0:{n:['室友',1,'aa'],cur:['TWD',1,'aa']}},m:{m1m1:{n:['我',1,'aa']}},e:{}}}];
 const c=await app({launch:url,stored:JSON.stringify(D)});ok(!c.pane(),'reopening from recents after joining does not ask again');
 ok(![a,b,c].some(x=>x.errs.length),'no script errors');console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});

// 分帳群組的測試（不在 App 裡執行）：分攤計算、記進自己帳本、多支手機同步、加密、惡意內容。
// 執行方式：npm i --no-save jsdom@24 fake-indexeddb ; node tests/split-groups.test.js www/index.html
const {JSDOM,VirtualConsole}=require('jsdom'),{IDBFactory,IDBKeyRange}=require('fake-indexeddb'),{webcrypto}=require('crypto');
const fs=require('fs'),html=fs.readFileSync(process.argv[2],'utf8');
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;console.log('PASS',m)}else{fail++;console.log('FAIL',m)}},eq=(a,b,m)=>ok(JSON.stringify(a)===JSON.stringify(b),m+(JSON.stringify(a)===JSON.stringify(b)?'':'\n   got  '+JSON.stringify(a)+'\n   want '+JSON.stringify(b)));
const nap=ms=>new Promise(r=>setTimeout(r,ms));
// 假的 Firebase：照 App 裡那份規則放行或拒絕
const DB='https://demo-test.firebasedatabase.app',srv={rooms:{},clock:Date.now(),log:[],open:false,dropReply:0};
const res=(status,body)=>({ok:status<300,status,json:async()=>JSON.parse(JSON.stringify(body===undefined?null:body))});
function put(room,op,v){const R=srv.rooms[room]=srv.rooms[room]||{};if(!srv.open&&(room.length<32||R[op]||!v||typeof v.d!='string'||v.d.length>20000||!v.t||v.t['.sv']!='timestamp'||Object.keys(v).length!=2||op.length>40))return 0;return 1}
async function server(url,o={}){const u=new URL(url);if(u.origin!=DB)throw new Error('offline');srv.log.push([o.method||'GET',url,o.body||'']);const m=/^\/shr\/(\w+)\/o(?:\/(\w+))?(\/t)?\.json$/.exec(u.pathname);await nap(1);
 if(!m)return srv.open?res(200,{}):res(401);const[,room,op,t]=m,R=srv.rooms[room]=srv.rooms[room]||{},now=()=>++srv.clock;
 if(o.method=='PUT'||o.method=='PATCH'){const B=o.method=='PUT'?{[op]:JSON.parse(o.body)}:JSON.parse(o.body);if(!Object.entries(B).every(([k,v])=>put(room,k,v)))return res(401,{error:'Permission denied'});const n=now();for(const k in B)R[k]={t:n,d:B[k].d};if(srv.dropReply){srv.dropReply--;throw new Error('reply lost')}return res(200,B)}
 if(op)return res(200,t?(R[op]||{}).t:R[op]);
 if(room.length<32)return res(401);const sa=+u.searchParams.get('startAt'),lim=+(u.searchParams.get('limitToFirst')||1e9);if(u.searchParams.get('orderBy')!='"t"')return res(400);
 return res(200,Object.fromEntries(Object.entries(R).filter(([,v])=>v.t>=sa).sort((a,b)=>a[1].t-b[1].t||(a[0]<b[0]?-1:1)).slice(0,lim)))}
async function boot({stored,url='https://app.test/www/'}={}){const net={on:true},errs=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(e.message));
 const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url,virtualConsole:vc,beforeParse(w){w.indexedDB=new IDBFactory();w.IDBKeyRange=IDBKeyRange;Object.defineProperty(w,'crypto',{value:webcrypto});w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.fetch=(u,o)=>net.on?server(u,o):Promise.reject(new Error('offline'));w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.scrollTo=()=>{};w.confirm=()=>{throw new Error('confirm called')};
  if(stored){w.localStorage.setItem('mp2',stored);w.localStorage.setItem('mp2_ts',String(Date.now()));w.localStorage.setItem('mp_ver','x')}}});
 const w=dom.window;for(let i=0;i<80&&!w.__rendered;i++)await nap(30);w.eval('clearInterval(0);gTick=()=>{};');
 const ev=c=>w.eval(c);return{w,ev,errs,net,json:c=>JSON.parse(ev(`JSON.stringify(${c})`)??'null'),sync:()=>ev('gSyncAll()'),txt:()=>w.document.body.textContent}}
const BLANK=JSON.stringify({leds:[{n:'日用總資產',i:'notebook'}],mems:['自己'],accs:[{id:1,n:'現金',t:'現金',init:10000},{id:2,n:'卡',t:'信用卡',init:0,sd:28,pd:15},{id:3,n:'日幣',t:'現金',init:100000,cur:'JPY'}],tx:[{id:5,date:'2026-12-01',type:'exp',cat:'飲食/外食',amt:80,acc:1,mem:'自己',led:'日用總資產',note:'私人便當',cur:'TWD'}],rates:{JPY:.21,USD:31.5}});
// 用跟使用者一樣的步驟記一筆：開記帳畫面 → 填金額 → 選分帳 → 完成
const rec=(d,g,o)=>d.ev(`(()=>{openAdd();S.f.amt="${o.a}";S.f.note=${JSON.stringify(o.n||'')};S.f.date=${JSON.stringify(o.d||'2026-12-20')};${o.inc?'setType("inc");S.f.cat="未分組/退款";':'S.f.cat="飲食/外食";'}${o.acc?`S.f.acc=${o.acc};`:''}sheet();gSplit();spGrp("${g}");${o.p?`spPay("${o.p}");`:''}${o.cur?`S.f.sg.cur="${o.cur}";spBody();`:''}${(o.off||[]).map(k=>`spOn("${k}");`).join('')}${o.t?`spMode("${o.t}");Object.assign(S.f.sg.v,${JSON.stringify(o.v)});spBody();`:''}closePick();done();})()`);
const net=(d,g)=>d.json(`(()=>{const L=gBy("${g}"),R=gCalc(L);return Object.fromEntries(gView(L).mem.map(m=>[m.n,R.net[m.id]/R.U]).sort())})()`);
const walOk=(d,g)=>d.ev(`(()=>{const L=gBy("${g}"),a=D.accs.find(a=>a.gid==L.id),R=gCalc(L);return Math.abs((a?bal(a):0)-(R.net[L.me]||0)/R.U)<1e-6})()`);
const sum0=(d,g)=>d.ev(`Object.values(gCalc(gBy("${g}")).net).reduce((a,b)=>a+b,0)`)===0;
(async()=>{
 const A=await boot({stored:BLANK});ok(A.w.__rendered&&!A.errs.length,'opens with existing data '+A.errs);
 eq(A.json('D.tx').length,1,'old record still there');ok(!A.w.document.querySelector('.card .row[onclick*=gGo]'),'no group card on home before any group');
 // 1. 分攤計算
 A.ev(`openAdd();S.f.amt="100";sheet();`);ok(A.w.document.getElementById('spb').textContent.includes('跟人分帳')&&!A.ev('S.f.sg'),'entry sheet: not shared by default');
 A.ev(`gSplit()`);ok(A.w.document.getElementById('gn1'),'no group yet: can create one in place');
 A.ev(`$("gn1").value="室友";$("gn2").value="阿明";spNew()`);const g=A.ev('D.grp[0].id'),me=A.ev('D.grp[0].me');
 A.ev(`$("spm").value="小美";spMem();$("spm").value="小美";spMem();$("spm").value="阿華";spMem()`);const [mei,hua]=['小美','阿華'].map(n=>A.ev(`gView(gBy("${g}")).mem.find(m=>m.n=="${n}").id`));
 eq(A.json(`gView(gBy("${g}")).mem.length`),3,'duplicate name refused');
 A.ev(`S.f.cat="飲食/外食";S.f.note="晚餐";S.f.date="2026-12-20";closePick();done()`);
 let n=net(A,g);ok(n['阿明']+n['小美']+n['阿華']===0&&[66,67].includes(n['阿明']),'100 split 3 ways sums exactly: '+JSON.stringify(n));
 let mine=A.json('D.tx.filter(t=>t.sg)');eq(mine.map(t=>[t.sl,t.type]).sort(),[['adv','trf'],['own','exp']],'own book: my share as expense + advance as transfer');
 eq(mine.reduce((s,t)=>s+t.amt,0),100,'cash goes down by the full 100');eq(A.ev('bal(D.accs[0])'),10000-80-100,'cash balance');ok(walOk(A,g),'advance account equals group balance');
 eq(A.ev(`sums(D.tx.filter(t=>t.date>="2026-12-01"))[1]`),80+mine.find(t=>t.sl=='own').amt,'spending total only counts my share');
 A.ev(`S.tab="book";S.ym="2026-12";S.page=null;render()`);ok(/室友/.test(A.w.document.getElementById('main').textContent)&&/別人要給我/.test(A.txt()),'home shows what others owe me');
 const heads=new Set();for(let i=0;i<60;i++){const r=A.json(`gAlloc(100,{"${me}":1,"${mei}":1,"${hua}":1},"e${i}")`);if(Object.values(r).reduce((a,b)=>a+b)!=100)heads.add('BAD');heads.add(Object.keys(r).find(k=>r[k]==34))}eq([heads.has('BAD'),heads.size],[false,3],'odd dollar rotates between people');
 rec(A,g,{a:300,n:'計程車',p:mei});ok(A.ev(`D.tx.some(t=>t.sl=="owe"&&t.amt==100&&t.acc==D.accs.find(a=>a.gid).id)`)&&A.ev('bal(D.accs[0])')==9820,'someone else paid: my share counts, my cash does not move');
 rec(A,g,{a:1000,n:'超市',t:'pc',v:{[me]:'50',[mei]:'30',[hua]:'20'}});rec(A,g,{a:700,n:'房間',t:'sh',v:{[me]:'2',[mei]:'1',[hua]:'1'}});rec(A,g,{a:900,n:'指定',t:'am',v:{[me]:'100',[mei]:'300',[hua]:'500'}});
 ok(sum0(A,g)&&walOk(A,g),'percent, shares and amounts all balance');eq(A.json(`gView(gBy("${g}")).ex.length`),5,'5 shared records');
 A.ev(`openAdd();S.f.amt="500";sheet();gSplit();spGrp("${g}");spMode("am");S.f.sg.v["${me}"]="1";closePick();done()`);eq(A.json(`gView(gBy("${g}")).ex.length`),5,'amounts that do not add up are not saved');A.ev('closeM()');await nap(350);
 // 外幣、退款、信用卡
 rec(A,g,{a:5000,n:'拉麵',acc:3});let y=A.json('D.tx.filter(t=>t.sg&&t.cur=="JPY")');eq(y.reduce((s,t)=>s+t.amt,0),5000,'JPY account drops by exactly 5000');ok(y.every(t=>t.sl!='own'||t.rt===.21)&&walOk(A,g)&&sum0(A,g),'JPY converted once at entry');
 const b4=net(A,g);A.ev('D.rates.JPY=.3;D.grp.forEach(L=>GV.delete(L));D.grp.forEach(gPost)');eq(net(A,g),b4,'later rate change does not move old balances');A.ev('D.rates.JPY=.21');
 const s0=A.ev(`bSpent({cats:[],accs:[],mems:[],kind:"global",led:"總資產"},"2026-12-01","2026-12-31")`);rec(A,g,{a:300,n:'退押金',inc:1,acc:1});eq(A.ev(`bSpent({cats:[],accs:[],mems:[],kind:"global",led:"總資產"},"2026-12-01","2026-12-31")`),s0-100,'shared refund: budget drops by my share only');ok(walOk(A,g)&&sum0(A,g),'refund balances');
 const td=A.ev('today()'),c0=A.ev('ccNext(D.accs[1]).cur');rec(A,g,{a:600,n:'刷卡',acc:2,d:td});eq(A.ev('ccNext(D.accs[1]).cur')-c0,A.ev('ccNext(D.accs[1]).nc')?600:600,'card statement includes the part paid for others');
 // 編輯、取消分帳、刪除與復原
 const e1=A.ev(`gView(gBy("${g}")).ex.find(e=>e.n=="超市").id`);A.ev(`openAdd(D.tx.find(t=>t.se=="${e1}").id)`);ok(A.ev('S.f.amt')=="1000"&&A.ev('S.f.sg.t')=="pc",'tapping my record opens the full shared one');A.ev('S.f.amt="2000";done()');ok(A.ev(`D.tx.find(t=>t.se=="${e1}"&&t.sl=="own").amt`)===1000&&walOk(A,g),'editing the total updates my share');await nap(350);
 A.ev(`gTap("${g}","${e1}");gSplit();S.f.sg=null;spBody();closePick();done()`);ok(!A.ev(`gView(gBy("${g}")).ex.some(e=>e.id=="${e1}")`)&&A.ev(`D.tx.filter(t=>!t.sg&&t.note=="超市"&&t.amt==2000).length`)===1,'switching to not shared makes it private again');await nap(350);
 const e2=A.ev(`gView(gBy("${g}")).ex.find(e=>e.n=="指定").id`),c2=A.ev('D.tx.length');A.ev(`gTap("${g}","${e2}");del()`);ok(!A.ev(`D.tx.some(t=>t.se=="${e2}")`),'delete removes it from group and book');A.w.document.querySelector('.toast.ut button').click();eq(A.ev('D.tx.length'),c2,'undo brings it back');await nap(350);
 // 改自己類別名稱不會被改回來
 A.ev(`D.tx.filter(t=>t.sl=="own"&&t.note=="晚餐").forEach(t=>t.cat="生活/水電");D.grp.forEach(gPost)`);eq(A.ev('D.tx.find(t=>t.sl=="own"&&t.note=="晚餐").cat'),'生活/水電','my own re-categorising is kept');
 // 結算
 const T=A.json(`gSettle({a:500,b:-300,c:-200,d:0})`);eq(T.map(x=>x.f+x.t+x.v).sort(),['ba300','ca200'],'settle: who pays whom');
 for(let k=0;k<300;k++){const N={},m=2+k%7;let s=0;for(let i=0;i<m-1;i++){N['p'+i]=Math.round((Math.random()-.5)*9999);s+=N['p'+i]}N.z=-s;const X=A.json(`gSettle(${JSON.stringify(N)})`),M={...N};X.forEach(x=>{M[x.f]+=x.v;M[x.t]-=x.v});if(Object.values(M).some(Boolean)||X.length>m-1||X.some(x=>x.v<=0)){ok(0,'settle random '+JSON.stringify(N));break}if(k==299)ok(1,'300 random groups settle to zero in at most n-1 payments')}
 A.ev(`S.page={t:"grp",id:"${g}",v:"who"};render()`);const pays=A.json(`gSettle(gCalc(gBy("${g}")).net)`),U=1;for(const x of pays){A.ev(`gPayP("${g}","","${x.f}","${x.t}",${x.v});_ok()`);await nap(350)}
 ok(Object.values(net(A,g)).every(v=>v===0)&&walOk(A,g),'marking all payments clears every balance');ok(/都結清了/.test(A.txt()),'page says settled');const tot=A.ev(`gCalc(gBy("${g}")).tot`);ok(tot>0,'payments are not counted as spending');
 ok(/付給|結清/.test(A.ev(`gText(gBy("${g}"))`)),'text to send');
 // 2. 同步
 ok(srv.log.length===0,'nothing leaves the phone before the cloud is turned on');
 ok(/規則/.test(await (srv.open=true,A.ev(`gTest("${DB}")`))),'setup check rejects open rules');srv.open=false;eq(await A.ev(`gTest("${DB}")`),'','setup check accepts the app\'s rules');
 A.ev(`gCloudP("${g}");$("gdb").value="${DB}/";`);await A.ev(`gCloudGo("${g}")`);const link=A.ev('$("glk").value');ok(/^https:\/\/app\.test\/www\/#j=[\w-]+$/.test(link),'invite link made');
 const before=net(A,g);ok(Object.values(before).every(v=>v===0)&&walOk(A,g)&&A.ev('D.grp[0].q.length')===0,'turning the cloud on keeps every record');
 const wire=JSON.stringify(srv.rooms)+JSON.stringify(srv.log);ok(!/室友|小美|晚餐|飲食|私人便當|現金/.test(wire)&&!wire.includes(A.ev('D.grp[0].k')),'cloud only sees encrypted text, never the key');
 const B=await boot({url:link});await nap(300);ok(B.w.location.hash===''&&B.ev('D.tx.length')===0,'friend opens link: empty book, key removed from address bar');ok(/加入「室友」/.test(B.txt())&&/小美/.test(B.txt()),'friend picks who they are');
 ok(!/私人便當/.test(JSON.stringify(B.json('D'))),'my private record never reaches the friend');B.ev(`gJoinOk("${mei}")`);await B.sync();await A.sync();
 const gb=B.ev('D.grp[0].id');eq(net(B,gb),net(A,g),'both phones agree');ok(walOk(B,gb)&&A.ev(`gView(gBy("${g}")).mem.find(m=>m.id=="${mei}").c`),'friend marked as joined');
 const D3=JSON.stringify(B.json('gView(D.grp[0])'));ok(!/"現金"|"卡"|日用總資產/.test(D3),'my account and ledger names are not shared');
 // 同時編輯：不同欄位都保留；同欄位兩邊一致
 rec(A,g,{a:100,n:'火鍋',d:'2026-12-22'});await A.sync();await B.sync();const e3=A.ev(`gView(gBy("${g}")).ex.find(e=>e.n=="火鍋").id`);A.net.on=B.net.on=false;
 A.ev(`gTap("${g}","${e3}");S.f.amt="900";done()`);B.ev(`gTap("${gb}","${e3}");$("fn").value="麻辣火鍋";done()`);rec(A,g,{a:60,n:'A離線'});rec(B,gb,{a:90,n:'B離線'});await A.sync();await B.sync();ok(/等連上網路/.test(A.ev('gStat(D.grp[0])')),'offline records wait: '+A.ev('gStat(D.grp[0])'));
 A.net.on=B.net.on=true;await Promise.all([A.sync(),B.sync()]);await A.sync();await B.sync();
 const v=x=>x.json('gView(D.grp[0]).ex.map(e=>[e.id,e.k,e.a,e.n,e.d,Object.entries(e.v).sort(),Object.entries(e.p)].map(x=>JSON.stringify(x)).join()).sort()');eq(v(A),v(B),'two phones edited at once: same result');const f=A.json(`gView(D.grp[0]).ex.find(e=>e.id=="${e3}")`);eq([f.a,f.n],[900,'麻辣火鍋'],'amount edit and note edit both kept');ok(walOk(A,g)&&walOk(B,gb)&&sum0(A,g),'books match after merge');
 A.net.on=B.net.on=false;A.ev(`gTap("${g}","${e3}");S.f.amt="800";done()`);B.ev(`gTap("${gb}","${e3}");S.f.amt="700";done()`);A.net.on=B.net.on=true;await B.sync();await A.sync();await B.sync();eq([A,B].map(x=>x.ev(`gView(D.grp[0]).ex.find(e=>e.id=="${e3}").a`)),[800,800],'same field edited at once: both phones show the later upload');
 A.net.on=B.net.on=false;A.ev(`gDelE(D.grp[0],"${e3}")`);B.ev(`gTap("${gb}","${e3}");$("fn").value="還在";done()`);A.net.on=B.net.on=true;await A.sync();await B.sync();await A.sync();eq([A,B].map(x=>x.ev(`gView(D.grp[0]).ex.some(e=>e.id=="${e3}")`)),[false,false],'deleted on one phone, edited on the other: stays deleted on both');
 // 伺服器收到了但回應遺失：不重複
 const c=A.ev('gView(D.grp[0]).ex.length');srv.dropReply=1;rec(A,g,{a:50,n:'斷線'});await A.sync();await nap(200);await A.sync();await B.sync();eq([A.ev('gView(D.grp[0]).ex.length'),B.ev('gView(D.grp[0]).ex.length'),A.ev('D.grp[0].q.length')],[c+1,c+1,0],'lost reply does not duplicate or get stuck');
 // 隨機操作後三支手機一致
 const C=await boot({url:link});await nap(300);C.ev('$("gjn").value="阿德";gJoinOk()');await C.sync();const gc=C.ev('D.grp[0].id');const devs=[[A,g],[B,gb],[C,gc]];
 for(let i=0;i<40;i++){const[d,q]=devs[i%3];d.net.on=Math.random()>.4;const L=d.json('gView(D.grp[0]).ex.filter(e=>e.k!="set").map(e=>e.id)'),r=Math.random();if(r<.5||!L.length)rec(d,q,{a:1+Math.floor(Math.random()*999),n:'r'+i,p:[me,mei,hua][i%3]});else{const id=L[Math.floor(Math.random()*L.length)];if(r<.8)d.ev(`gTap("${q}","${id}");S.f.amt="${1+i*7}";S.f.sg.t="eq";done()`);else d.ev(`gDelE(D.grp[0],"${id}")`)}if(i%4==0)await d.sync()}
 for(const[d]of devs)d.net.on=true;for(let k=0;k<2;k++)for(const[d]of devs)await d.sync();eq(v(B),v(A),'random edits on 3 phones: B = A');eq(v(C),v(A),'random edits on 3 phones: C = A');ok(devs.every(([d,q])=>walOk(d,q)&&sum0(d,q)),'all three books still balance');
 // 重開、備份還原
 await A.ev('flushSave(1)');const raw=A.w.localStorage.getItem('mp2'),A2=await boot({stored:raw});eq(v(A2),v(A),'reopening keeps the group');eq(A2.ev('D.tx.length'),A.ev('D.tx.length'),'reopening does not duplicate my records');A2.w.close();
 // 惡意內容
 const evil=`<img src=x onerror=alert(1)>');alert(1)//`;C.ev(`(()=>{const L=D.grp[0];gOp(L,"m",gRnd().slice(0,12),{n:${JSON.stringify(evil)}});gOp(L,"e","evil1",{m:{k:"exp",a:10,cur:"TWD",rt:1,p:{"${me}":10},t:"eq",v:{"${me}":1,"constructor":1,"__proto__":1}},d:"2026-12-23",n:${JSON.stringify(evil)},c:${JSON.stringify(evil)}});gOp(L,"e","evil2",{m:{k:"exp",a:"NaN",p:7},d:"x"});gOp(L,"e","evil3",{m:null,d:5})})()`);await C.sync();await A.sync();
 for(const p of ['{t:"grp",id:D.grp[0].id,v:"who"}','{t:"grp",id:D.grp[0].id,v:"list"}','{t:"grp",id:D.grp[0].id,v:"mem"}','null']){A.ev(`S.page=${p};S.tab="book";S.ym="2026-12";render()`)}A.ev(`S.page=null;S.tab="cht";render();S.tab="book";render();gTap(D.grp[0].id,"evil1");gSplit()`);
 ok(!A.w.document.querySelector('img')&&!A.errs.length&&sum0(A,g),'hostile names, notes and numbers are harmless '+A.errs);A.ev('closePick();closeM()');await nap(350);
 // 換新連結
 A.ev(`S.page={t:"grp",id:"${g}",v:"who"};render()`);const r0=A.ev('D.grp[0].r');ok(await A.ev(`gRot(gBy("${g}"))`)===1&&A.ev('D.grp[0].r')!=r0,'new link made');await B.sync();ok(B.ev('gView(D.grp[0]).mv')===true,'old link: other phones are told');const nB=B.ev('D.tx.length');rec(A,g,{a:33,n:'新房間'});await A.sync();await B.sync();ok(!B.ev('gView(D.grp[0]).ex.some(e=>e.n=="新房間")'),'old link sees nothing new');
 B.ev(`gJoinP(${JSON.stringify(A.ev('gLink(D.grp[0])'))})`);await nap(200);await B.sync();ok(B.ev('D.grp.length')===1&&B.ev('gView(D.grp[0]).ex.some(e=>e.n=="新房間")')&&walOk(B,gb),'new link continues the same group, no duplicates');ok(B.ev('new Set(D.tx.filter(t=>t.se).map(t=>t.se+t.sl)).size')===B.ev('D.tx.filter(t=>t.se).length'),'no doubled records');await nap(350);
 // 離開再加回來
 const n1=B.ev('D.tx.length'),bl=B.ev('D.accs.reduce((s,a)=>s+bal(a)*rate(a.cur),0)');B.ev(`gOutP("${gb}");_ok()`);eq([B.ev('D.grp.length'),B.ev('D.tx.length'),B.ev('D.accs.reduce((s,a)=>s+bal(a)*rate(a.cur),0)')],[0,n1,bl],'leaving keeps my own records and balances');await nap(350);B.ev(`gJoinP(${JSON.stringify(A.ev('gLink(D.grp[0])'))})`);await nap(200);B.ev(`gJoinOk("${mei}")`);await B.sync();eq(B.ev('D.tx.length'),n1,'joining again does not double my records');
 ok(B.ev('gParse("https://x/#j=abc")')===null&&A.ev(`gParse(location.origin+"/#j="+gB64(gEn(JSON.stringify({u:"https://evil.example",r:"${'a'.repeat(32)}",k:"${'a'.repeat(43)}"}))))`)===null,'bad links and other hosts refused');
 eq([A,B,C].flatMap(d=>d.errs),[],'no script errors');console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});

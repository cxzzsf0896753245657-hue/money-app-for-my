// 常用備註快選的測試（不在 App 裡執行）。執行方式：npm i --no-save jsdom@24 fake-indexeddb ; node tests/quick-notes.test.js www/index.html
const {JSDOM,VirtualConsole}=require('jsdom');require('fake-indexeddb/auto');
const fs=require('fs');const html=fs.readFileSync(process.argv[2],'utf8');
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;console.log('PASS',m)}else{fail++;console.log('FAIL',m)}};
async function boot(stored){
 const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>errs.push(e.message));
 const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',virtualConsole:vc,
  beforeParse(w){w.indexedDB=indexedDB;w.IDBKeyRange=IDBKeyRange;w.fetch=()=>Promise.reject(new Error('offline'));w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){}}));w.scrollTo=()=>{};w.confirm=()=>true;
   if(stored){w.localStorage.setItem('mp2',stored);w.localStorage.setItem('mp2_ts',String(Date.now()));w.localStorage.setItem('mp_ver','2026.12.13a')}}});
 const w=dom.window;for(let i=0;i<60&&!w.__rendered;i++)await new Promise(r=>setTimeout(r,50));
 return {w,errs,ev:c=>w.eval(c)};
}
(async()=>{
 // 1. demo data, open add sheet, food category
 let {w,errs,ev}=await boot();
 ok(w.__rendered,'app renders');
 ev(`D.tx.push(
  {id:rid(),date:today(),time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:100,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"便當",cur:"TWD"},
  {id:rid(),date:today(),time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:100,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"便當",cur:"TWD"},
  {id:rid(),date:today(),time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:120,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"拉麵",cur:"TWD"},
  {id:rid(),date:"2020-01-01",time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:90,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"舊的",cur:"TWD"},
  {id:rid(),date:"2020-01-01",time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:90,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"舊的",cur:"TWD"},
  {id:rid(),date:"2020-01-01",time:"10:00:00",type:"exp",cat:"飲食/午餐",amt:90,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"舊的",cur:"TWD"},
  {id:rid(),date:today(),time:"10:00:00",type:"inc",cat:"飲食/午餐",amt:90,acc:D.accs[0].id,mem:"自己",led:"日用總資產",note:"收入那邊",cur:"TWD"})`);
 const auto=ev(`qnAuto("exp","飲食/午餐")`);
 ok(auto[0]=="便當"&&auto[1]=="拉麵"&&auto.includes("舊的")&&auto.indexOf("舊的")>1,'auto ranks recent-year usage first: '+JSON.stringify(auto.slice(0,4)));
 ok(!auto.includes("收入那邊"),'other type with same category name not mixed in');
 ev(`openAdd();S.f.type="exp";S.f.cat="飲食/午餐";sheet()`);
 const chips=()=>[...w.document.querySelectorAll('#qn button')].map(b=>b.textContent.trim());
 ok(chips()[0]=="便當",'chips shown in entry sheet: '+JSON.stringify(chips()));
 ev(`qnTap(0)`);ok(w.document.getElementById('fn').value=="便當"&&ev('S.f.note')=="便當",'tap chip fills note');
 ok(w.document.querySelector('#qn button.on').textContent.trim()=="便當",'selected chip highlighted');
 ev(`qnTap(0)`);ok(w.document.getElementById('fn').value=="",'tap again clears note');
 // pin custom
 ev(`$("fn").value="加蛋";$("fn").dispatchEvent(new Event("input"))`);
 ev(`qnEdit()`);ok(chips()[0].includes('固定「加蛋」'),'edit mode offers to pin typed note');
 ev(`qnAdd()`);ok(JSON.stringify(ev('D.qn["exp|飲食/午餐"].p'))=='["加蛋"]','pinned note stored');
 ev(`S.qe=0;$("fn").value="";S.f.note="";qnDraw()`);ok(chips()[0]=="加蛋",'pinned note shown first: '+JSON.stringify(chips()));
 // hide auto
 ev(`qnEdit()`);const iRam=ev(`S.qL.findIndex(x=>x[0]=="拉麵")`);ev(`qnDel(${iRam})`);
 ok(!ev(`qnList("exp","飲食/午餐").A`).includes("拉麵")&&ev('D.qn["exp|飲食/午餐"].h').includes("拉麵"),'removed auto note hidden');
 ev(`qnUnhide()`);ok(ev(`qnList("exp","飲食/午餐").A`).includes("拉麵"),'unhide restores');
 // unpin
 const iEgg=ev(`S.qL.findIndex(x=>x[0]=="加蛋")`);ev(`qnTap(${iEgg})`);ok(!ev(`(D.qn["exp|飲食/午餐"]||{p:[]}).p`).includes("加蛋"),'tap in edit mode unpins');
 ok(!("exp|飲食/午餐" in ev('D.qn')),'empty setting cleaned up');
 // pick another category redraws
 ev(`S.qe=0;pickCat("交通/機車")`);ok(!chips().includes("便當"),'switching category redraws chips: '+JSON.stringify(chips()));
 // empty category hint
 ev(`D.qn={};pickCat("zz/none")`);ok(w.document.querySelector('#qn small')!=null,'empty category shows hint');
 // save record with note via chip, then again-mode
 ev(`S.f.cat="飲食/午餐";S.f.amt="50";qnDraw();qnTap(0);done(true)`);
 ok(ev(`D.tx.filter(x=>x.cat=="飲食/午餐"&&x.note=="便當"&&x.amt==50).length`)==1,'record saved with chip note');
 ok(w.document.getElementById('fn').value==""&&chips().length>0,'again-mode clears note, chips stay');
 // transfer
 ev(`D.tx.push({id:rid(),date:today(),time:"1",type:"trf",cat:"",amt:5,acc:D.accs[0].id,to:D.accs[1].id,mem:"自己",led:"日用總資產",note:"繳卡費",cur:"TWD"});setType("trf")`);
 ok(chips().includes("繳卡費"),'transfer notes offered');
 // rename hooks, through the real category edit form
 ev(`window.__P=C.exp[0].n;window.__S=C.exp[0].s[0][0];D.qn={["exp|"+__P+"/"+__S]:{p:["加蛋"],h:[]}}`);
 ev(`editCat("exp",0,0);$("c2").value="改名子類";_ok()`);
 ok(ev('JSON.stringify(D.qn)')==JSON.stringify({["exp|"+ev('__P')+"/改名子類"]:{p:["加蛋"],h:[]}}),'sub-category rename moves pins: '+ev('JSON.stringify(D.qn)'));
 ev(`editCat("exp",0,-1);$("c2").value="改名大類";_ok()`);
 ok(ev('JSON.stringify(D.qn)')=='{"exp|改名大類/改名子類":{"p":["加蛋"],"h":[]}}','top category rename moves pins: '+ev('JSON.stringify(D.qn)'));
 // full editCat flow through the form
 ok(errs.length==0,'no script errors: '+errs.join(' | '));
 // 2. backward compat: old data without qn, and junk qn
 const old=ev(`(()=>{const d=JSON.parse(JSON.stringify(D));delete d.qn;return JSON.stringify(d)})()`);
 let b=await boot(old);ok(b.w.__rendered&&JSON.stringify(b.ev('D.qn'))=='{}','old data without qn loads, qn={}');
 ok(b.ev('D.tx.length')==ev('D.tx.length'),'all records kept');
 const junk=ev(`(()=>{const d=JSON.parse(JSON.stringify(D));d.qn={"a":{p:["x"," x ",3,""],h:["x","y"]},"b":null,"c":{p:[],h:[]}};return JSON.stringify(d)})()`);
 b=await boot(junk);ok(JSON.stringify(b.ev('D.qn'))=='{"a":{"p":["x"],"h":["y"]}}','bad qn data cleaned: '+JSON.stringify(b.ev('D.qn')));
 b=await boot(JSON.stringify(Object.assign(JSON.parse(old),{qn:[1,2]})));ok(JSON.stringify(b.ev('D.qn'))=='{}','array qn reset');
 // backup restore keeps qn
 ev(`D.qn={"exp|飲食/午餐":{p:["加蛋"],h:["拉麵"]}};save()`);const bk=ev('JSON.stringify(D)');
 b=await boot(old);await b.ev(`applyRaw(${JSON.stringify(bk)})`);ok(JSON.stringify(b.ev('D.qn'))=='{"exp|飲食/午餐":{"p":["加蛋"],"h":["拉麵"]}}','backup restore keeps quick notes');
 ok(b.errs.length==0,'no errors after restore: '+b.errs.join('|'));
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});

// 圖表支出排行：有預算的類別，進度條要等於預算使用率（超支填滿、變紅），沒預算的維持佔總支出比例。
// 執行方式：npm i --no-save jsdom@24 fake-indexeddb ; node tests/chart-budget-bar.test.js www/index.html
const {JSDOM,VirtualConsole}=require('jsdom');require('fake-indexeddb/auto');
const fs=require('fs');const html=fs.readFileSync(process.argv[2],'utf8');
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;console.log('PASS',m)}else{fail++;console.log('FAIL',m)}};
(async()=>{
 const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>errs.push(e.message));
 const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',virtualConsole:vc,
  beforeParse(w){w.indexedDB=indexedDB;w.IDBKeyRange=IDBKeyRange;w.fetch=()=>Promise.reject(new Error('offline'));w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){}}));w.scrollTo=()=>{};w.confirm=()=>true}});
 const w=dom.window;for(let i=0;i<60&&!w.__rendered;i++)await new Promise(r=>setTimeout(r,50));
 const ev=c=>w.eval(c);ok(w.__rendered,'app renders');
 // 三個類別：A 超支、B 用 85%、C 用 40%，D 沒預算
 ev(`window.__c=C.exp.slice(0,4).map(c=>c.n);const L=D.tx.find(t=>inL(t))?.led||"日用總資產";
  D.tx=D.tx.filter(t=>!(t.date.slice(0,7)==today().slice(0,7)));
  const add=(c,a)=>D.tx.push({id:rid(),date:today(),time:"10:00:00",type:"exp",cat:c+"/"+(C.exp.find(x=>x.n==c).s[0]||[c])[0],amt:a,acc:D.accs[0].id,mem:"自己",led:L,note:"",cur:"TWD"});
  add(__c[0],12900);add(__c[1],8500);add(__c[2],400);add(__c[3],3000);
  D.bp=D.bp||{};D.bp.daily=[{cat:__c[0],amt:10000,n:"a"},{cat:__c[1],amt:10000,n:"b"},{cat:__c[2],amt:1000,n:"c"}];D.bp.annual=[];D.bph={};
  S.ct="exp";S.sub="cat";crM(+today().slice(0,4),+today().slice(5,7))`);
 const box=w.document.createElement('div');box.innerHTML=ev('vCht_()');
 const rows=[...box.querySelectorAll('.crh')].map(r=>({n:r.querySelector('b').textContent,w:parseFloat(r.querySelector('.cbar i').style.width),bg:r.querySelector('.cbar i').getAttribute('style'),t:r.querySelector('small').textContent}));
 const R=n=>rows.find(r=>r.n==n);const c=ev('__c');
 console.log(rows.map(r=>r.n+' '+r.w+'% | '+r.t).join('\n'));
 ok(R(c[0])&&R(c[0]).w==100&&/var\(--exp\)/.test(R(c[0]).bg)&&/129%/.test(R(c[0]).t),'over budget (129%): bar full and red');
 ok(R(c[1])&&R(c[1]).w==85&&/#c9a04a/.test(R(c[1]).bg),'85% used: bar 85% and amber');
 ok(R(c[2])&&R(c[2]).w==40&&!/--exp|#c9a04a/.test(R(c[2]).bg),'40% used: bar 40% in category colour');
 const tot=12900+8500+400+3000;
 ok(R(c[3])&&Math.abs(R(c[3]).w-3000/tot*100)<0.01&&!/預算/.test(R(c[3]).t),'no budget: bar = share of total spending');
 ok(errs.length==0,'no errors: '+errs.join('; '));
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})();

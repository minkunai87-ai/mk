// Run: node tests/bullet-jump-render.spec.js (optional CHROME_PATH).
// Real MK renderer with published source rows; all external requests are blocked.
const path=require('node:path'), fs=require('node:fs'), {chromium}=require('playwright-core'), assert=require('node:assert/strict');
const source=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const a=source.indexOf('    function* iterateAnkiRows('),b=source.indexOf('    function isUuid(',a);
const readRows=new Function(source.slice(a,b)+'\nreturn iterateAnkiRows;')();
const rows=[];
for(const row of readRows(fs.readFileSync(path.resolve(__dirname,'../소방관계법규.txt'),'utf8'))){if(row.length<6||!row[3].includes('main-sibling-list')||!row[3].includes('sibling-block'))continue;if(!rows.length||rows[0][0]===row[0])rows.push(row);if(rows.length===5)break;}
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,...(process.env.CHROME_PATH?{}:{channel:'chrome'}),args:['--no-sandbox']});
try{
 for(const mobile of [false,true]){
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
 const page=await context.newPage();
 await page.route('**/*',r=>r.request().url()==='https://mk-test.invalid/?mkFreshDiag=1'?r.fulfill({status:200,contentType:'text/html',body:source.replace('window.onload = async function()','window.__mkTestStartup = async function()')}):r.abort());
 page.on('pageerror',e=>console.log('page error',e.message));
 await page.goto('https://mk-test.invalid/?mkFreshDiag=1');
 const result=await page.evaluate(rows=>{
 const data=rows.map((r,i)=>({id:r[1],blockId:r[2],q:r[3],a:r[3],extra:r[4],breadcrumb:r[5],isLogseq:true,sourceOrder:i,deck:r[0]}));
 currentDeckName=data[0].deck;originalDeck=data;activeDeck=data.slice();currentIndex=0;
 showCard();
 const q=document.getElementById('question-section');
 const candidates=Array.from(q.querySelectorAll('.main-sibling-list > li.sibling-block')).map((li,i)=>({li,target:mkBulletFindCard(li,q,data[0],data)})).filter(x=>x.target);
 const target=candidates[0];if(!target)return {error:'no matches',count:q.querySelectorAll('.mk-bullet-jump').length};
 target.li.dataset.testTarget='1';
 return {index:activeDeck.indexOf(target.target),count:q.querySelectorAll('.mk-bullet-jump').length,matched:candidates.length,current:getCurrentCardId(),stats:JSON.stringify(getReviewHistory()),storage:window.__MK_FRESH_DIAG_STATE__?.blockedFirebaseWrites};
 },rows);
 console.log('render',mobile,{index:result.index,count:result.count,matched:result.matched});assert(!result.error);
 const button=page.locator('[data-test-target] > .mk-bullet-jump');if(mobile)await button.tap();else await button.click();
 const next=await page.evaluate(()=>({index:currentIndex,cardId:getCurrentCardId(),focus:!!mkCurrentLogseqProblemOwner(document.getElementById('question-section'),activeDeck[currentIndex]),stats:JSON.stringify(getReviewHistory()),blocked:window.__MK_FRESH_DIAG_STATE__?.blockedFirebaseWrites}));
 console.log('after',mobile,{index:next.index,focus:next.focus,blocked:next.blocked});assert.equal(next.index,result.index);assert(next.focus);assert.equal(next.blocked,0);assert.equal(next.stats,result.stats);
 await context.close();
 }
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

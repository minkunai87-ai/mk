// Run: node tests/bullet-jump.spec.js (optional CHROME_PATH).
// Isolated browser DOM: no live app, Firebase, or user storage writes.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'), source=fs.readFileSync(path.join(root,'index.html'),'utf8');
function extract(start,end){const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert(a>=0&&b>a,start);return source.slice(a,b);}
const code=extract('    const mkBulletSourceCache =','    let mkOrdinaryCardContextRenderToken =')+
    extract('    function cloneMkHierarchyOwnContent(','function getMkArrowOwnBlockText(')+
    extract('    function mkIsOrdinaryQuestionLineList(','    function getMkOrdinaryCardOwnList(')+
    extract('    function mkHierarchyStableNodeId(','    const mkHierarchyOutlineCache')+
    extract('    function mkCurrentLogseqProblemOwner(','    // A question page can contain hundreds');
const css=extract('    ul.ancestor-list {','    .ls-active > div');
const readRows=new Function(extract('    function* iterateAnkiRows(','    function isUuid(')+'\nreturn iterateAnkiRows;')();
const real=[];
for(const f of ['소방관계법규.txt','소방학개론.txt']){
    for(const row of readRows(fs.readFileSync(path.join(root,f),'utf8'))){
        if(row.length<6||!row[3].includes('main-sibling-list')||!row[3].includes('sibling-block'))continue;
        if(!real.length||real[0].deck===row[0])real.push({id:row[1],blockId:row[2],q:row[3],deck:row[0],breadcrumb:row[5],isLogseq:true,sourceOrder:real.length});
        if(real.length>=5)break;
    }if(real.length>=5)break;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined, ...(process.env.CHROME_PATH?{}:{channel:'chrome'}),args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage();
    await page.route('**/*',route=>route.abort());
    await page.setContent('<style>ul,li{list-style:none;padding:0;margin:0}.text-area{font:18px Arial;color:#222}'+css+'</style><div id="question-section" class="text-area"></div><div id="answer-section" class="text-area"></div>');
    const result=await page.evaluate(({code,real})=>{
      let activeDeck=[], originalDeck=[], currentIndex=0,previousCardIndex=null,originalOrderContext=null;
      let moves=0, saves=0, focused=0, scrolled=0, full=0;
      const normalizeDeckPath=s=>s, isMkArrowCard=c=>c.type==='arrow', isMkCSCardFast=c=>c.type==='cs';
      const mkIsRenderedProblemAnchor=n=>!!n, scrollElementToProblemPosition=()=>{scrolled++;return true;};
      const scrollToCurrentProblem=()=>{focused++;}, showToast=()=>{};
      const enterOriginalOrderContext=id=>{full++;activeDeck=originalDeck.slice();currentIndex=activeDeck.findIndex(c=>c.id===id);showCard();};
      const saveCurrentProgress=()=>saves++;
      const q=document.getElementById('question-section');
      const showCard=()=>{moves++;q.innerHTML=activeDeck[currentIndex].q;mkBindBulletNavigation(q,activeDeck[currentIndex]);};
      const api=eval('(()=>{'+code+'\n;return {mkBulletFindCard,mkBulletTrace,mkBindBulletNavigation,mkBulletNavigate};})()');
      const {mkBulletFindCard,mkBindBulletNavigation,mkBulletNavigate}=api;
      function check(ok,message){if(!ok)throw Error(message);}
      const arrow='<span>Q arrow <b>:-></b> <span class="cloze-wrapper"><span class="cloze-q">[...]</span><span class="cloze-a">answer</span></span></span>';
      const cs='<span>Q CS <span class="mk-cs-wrapper"><span class="mk-cs-mask">[...]</span><span class="mk-cs-answer">answer</span></span></span>';
      const ordinary='<span>Q card #card</span><ul class="children-list mk-card-answer-real"><li class="children"><span>Explanation</span></li></ul>';
      const table='<span>Q table</span><table><tr><td>A</td><td><span class="mk-cs-wrapper">[...]</span></td></tr></table>';
      const rows=[arrow,cs,ordinary,table];
      const wrap=i=>'<div class="ancestor-wrapper"><ul class="ancestor-list"><li>Chapter</li></ul></div><ul class="children-list main-sibling-list">'+rows.map((v,j)=>'<li class="children '+(i===j?'active-block':'sibling-block')+'">'+v+'</li>').join('')+'</ul>';
      const cards=rows.map((_,i)=>({id:'id'+i,blockId:'block'+i,deck:'d',breadcrumb:'b',sourceOrder:i,q:wrap(i),isLogseq:true,type:['arrow','cs','card','cs'][i]}));
      originalDeck=cards;activeDeck=cards.slice();currentIndex=0;showCard();
      const ownRows=()=>q.querySelectorAll('.main-sibling-list > li');
      check(ownRows().length===4,'four bullets');
      check(mkBulletFindCard(ownRows()[1],q,cards[0],cards)===cards[1],'CS candidate');
      check(mkBulletFindCard(ownRows()[2],q,cards[0],cards)===cards[2],'ordinary candidate');
      check(mkBulletFindCard(ownRows()[3],q,cards[0],cards)===cards[3],'table candidate');
      mkBulletNavigate(ownRows()[1],q);
      check(currentIndex===1&&saves===1,'CS navigation');
      mkBulletNavigate(ownRows()[2].querySelector('li'),q);
      check(currentIndex===2&&saves===2,'explanation navigation');
      mkBulletNavigate(q.querySelector('.ancestor-list li'),q);
      check(scrolled===1&&currentIndex===2,'parent scroll');
      mkBindBulletNavigation(q,cards[2]);check(q.querySelectorAll('.mk-bullet-jump').length===6,'no duplicated hit targets');
      const duplicate={...cards[3],id:'dup',blockId:'other'};
      check(mkBulletFindCard(ownRows()[3],q,cards[2],[...cards,duplicate])===null,'ambiguous source refused');
      activeDeck=[cards[2]];currentIndex=0;showCard();
      mkBulletNavigate(ownRows()[3],q);
      check(full===1&&currentIndex===3&&saves===2,'filtered source uses full context without saving grade');
      const nested=(i)=>'<ul class="children-list main-sibling-list"><li class="children"><span>Parent A</span><ul class="children-list"><li class="children '+(i===0?'active-block':'sibling-block')+'"><span>Nested <span class="cloze-wrapper"><span class="cloze-q">[...]</span><span class="cloze-a">A</span></span></span></li><li class="children '+(i===1?'active-block':'sibling-block')+'"><span>Nested two {{c1::B}}</span></li></ul></li></ul>';
      const n1={...cards[0],id:'nested1',blockId:'nested1',q:nested(0)}, n2={...cards[1],id:'nested2',blockId:'nested2',q:nested(1)};
      q.innerHTML=n1.q;
      const nrow=q.querySelector('li.sibling-block');
      check(mkBulletFindCard(nrow,q,n1,[n1,n2])===n2,'nested ordinary cloze card');
      const n3={...n2,id:'nested2_second',sourceOrder:5};
      check(mkBulletFindCard(nrow,q,n1,[n1,n3,n2])===n2,'first group of same source');
      // Existing real source snapshots contain no LI UUID; verify exact matching.
      let realMatches=0;
      if(real.length) {
        const card=real[0];q.innerHTML=card.q;
        for(const li of q.querySelectorAll('.main-sibling-list > li.sibling-block')){
          if(mkBulletFindCard(li,q,card,real))realMatches++;
        }
      }
      check(realMatches>0,'actual exported row matching');
      originalDeck=cards;activeDeck=cards;currentIndex=0;showCard();
      window.__bulletResult=()=>({index:currentIndex,saves,moves,focused,scrolled,full,realMatches});
      return {realMatches};
    },{code,real}).catch(e=>({error:String(e)}));
    if(result.error)throw Error(result.error);
    const bullet=page.locator('.main-sibling-list > li').nth(1).locator(':scope > .mk-bullet-jump');
    if(mobile)await bullet.tap();else await bullet.click();
    const state=await page.evaluate(()=>window.__bulletResult());
    assert.equal(state.index,1);assert.equal(state.saves,3);
    console.log(mobile?'mobile touch':'desktop click',state);
    await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

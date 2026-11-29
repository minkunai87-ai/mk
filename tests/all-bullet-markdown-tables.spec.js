// Run: node tests/all-bullet-markdown-tables.spec.js
// Requires playwright-core and a local Chrome installation (channel: chrome).
// No Firebase, app startup, user storage, or network is accessed by this audit.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
function extract(start,end){
    const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
    assert(a>=0&&b>a,'missing source '+start);
    return source.slice(a,b);
}
const parser=extract('function mkPipeRow(','    function normalizeMkRenderedTables(')+
    extract('function renderMkPipeTablesInsideElements(','function maskMkCSContextMacros(');
const readRows=new Function(extract('    function* iterateAnkiRows(','    function isUuid(')+'\nreturn iterateAnkiRows;')();
const fixtures=[
    {name:'screenshot sibling chemical foam',html:'<ul><li class="active-block"><span>현재 문제</span></li><li class="sibling-block"><span>|화학포 저장방식|종류|특징|<br>|건식|1약 건식|1개의 hopper|<br>||2약 건식|2개의 hopper|</span></li><li class="sibling-block"><span>|특징|<br>|친매성 {{cs ↑}}|<br>|환원시간 {{cs ↓}}|</span></li></ul>',tables:2,cols:[3,1]},
    {name:'existing HTML and raw sibling',html:'<ul><li><table><tbody><tr><td>existing</td></tr></tbody></table></li><li><span>|A|B|<br>|---|---|<br>|C|D|</span></li><li>following bullet</li></ul>',tables:2,cols:[2],existing:1},
    {name:'nested owner and separate child',html:'<ul><li>|A|B|<br>|C|D|<ul><li><span>|E|F|<br>|G|H|</span></li></ul></li><li>next</li></ul>',tables:2,cols:[2,2]},
    {name:'same bullet multiple tables and notes',html:'<div>before<br>|A|B|<br>|C|D|<br><br>middle<br>|E|F|<br>|---|---|<br>|G|H|<br>after</div>',tables:2,cols:[2,2],text:['before','middle','after']},
    {name:'inline formatting and macro pipe',html:'<span>|<b>헤더</b>|값|<br>|---|---|<br>|<a title="a|b" href="#x">link</a>|{{cs X|Y}}|</span>',tables:1,cols:[2],selector:'td a[title="a|b"]'},
    {name:'hidden cloze and focused CS',html:'<span>|정답|설명|<br>|<span class="mk-cs-wrapper mk-cs-target"><span class="mk-cs-mask">[...]</span><span class="mk-cs-answer">A</span></span>|B|</span>',tables:1,cols:[2],selector:'.mk-cs-target .mk-cs-answer'},
    {name:'literal newlines',html:'<div>|A|B|\n|---|---|\n|C|D|\nnotes</div>',tables:1,cols:[2],text:['notes']},
    {name:'paragraph rows',html:'<div><p>|A|B|</p><p>|---|---|</p><p>|C|D|</p><p>following</p></div>',tables:1,cols:[2],text:['following']},
    {name:'optional edges, alignment',html:'<span>A | B<br>:--- | ---:<br>C | D</span>',tables:1,cols:[2]},
    {name:'literal code and stray pipe',html:'<div>text | text<br>not a table</div><pre>|A|B|\n|C|D|</pre><ul><li>|A|B|</li><li>|C|D|</li></ul>',tables:0,cols:[]},
    {name:'extra and hidden answer',html:'<div class="mk-extra-content"><span class="extra-label">💡 추가 해설</span><div>|설명|<br>|한 줄|</div></div><ul><li class="mk-card-context"><ul class="mk-card-answer-real"><li><span>|A|B|<br>|C|D|</span></li></ul></li></ul>',tables:2,cols:[1,2]},
    {name:'no header separator, empty cells',html:'<span>|A|B|<br>||C|<br>|D||</span>',tables:1,cols:[2]},
    {name:'escape pipe, one column separator',html:'<div>|A|<br>|---|<br>|x\\|y|</div>',tables:1,cols:[1],text:['x|y']},
    {name:'existing IO unaffected, sibling raw table',html:'<ul><li><div class="mk-io-wrapper"><span>|A|B|<br>|C|D|</span></div></li><li><span>|E|F|<br>|G|H|</span></li></ul>',tables:1,cols:[2]},
    {name:'actual residual mismatched separator width',html:'<span><strong>관할</strong><br>| 구분 | 소방위 이하 | 소방경 이상 | 소방준감 이상 |<br>|---|---|---|<br>| 시·도 | ○ | ○ | 국무총리 |<br>| ○ (시·도) |</span>',tables:1,cols:[4],text:['○ (시·도)']},
    {name:'actual residual header block reference',html:'<span>| 구분 | 핵심 내용 |<br>|---|---|<br>| 소방펌프 | 원심펌프 |<br><br>| 문제 ref. <span data-source-uuid="a"><br>      <span> 소방펌프<br>        </span><br>    </span> | 정답 | 핵심 |<br>|---|---|---|<br>| 보기 | | |<br>| 터빈 펌프 | {{cs A}} | {{cs B}} |</span>',tables:2,cols:[2,3],selector:'th [data-source-uuid="a"]'},
    {name:'ancestor table before nested list',html:'<div class="ancestor-wrapper"><ul><li><span>|상위|값|<br>|A|B|</span><ul><li>child</li></ul></li></ul></div>',tables:1,cols:[2]}
];
async function main(){
    const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
    try {
        const page=await browser.newPage();
        await page.evaluate(code=>{globalThis.renderAudit=new Function(code+'\nreturn renderMkPipeTablesInsideElements;')();},parser);
        const tested=await page.evaluate(fixtures=>fixtures.map(f=>{
            const root=document.createElement('div');root.innerHTML=f.html;
            const li=root.querySelectorAll('li').length,ul=root.querySelectorAll('ul,ol').length;
            const converted=globalThis.renderAudit(root);
            const generated=Array.from(root.querySelectorAll('table.mk-markdown-pipe-table'));
            const columns=generated.map(t=>t.querySelectorAll('thead th').length);
            return {name:f.name,converted,columns,tables:root.querySelectorAll('table').length,liPreserved:root.querySelectorAll('li').length===li,ulPreserved:root.querySelectorAll('ul,ol').length===ul,
                selector:!f.selector||!!root.querySelector(f.selector),text:(f.text||[]).every(t=>root.textContent.includes(t)),idempotent:globalThis.renderAudit(root)===0,
                html:root.innerHTML};
        }),fixtures);
        for(let i=0;i<fixtures.length;i++){
            const f=fixtures[i],r=tested[i];
            assert.equal(r.tables,f.tables,f.name+' count '+r.html);
            assert.deepEqual(r.columns,f.cols,f.name+' column widths');
            assert(r.liPreserved&&r.ulPreserved&&r.selector&&r.text&&r.idempotent,f.name+' preservation');
        }
        console.log('PASS: '+fixtures.length+' Chromium DOM regression fixtures');
        if(process.argv.includes('--fixture-only'))return;
        // Independent visible-text detector for remaining pipe-table-shaped
        // rows. Scope to a single host and do not scan existing HTML tables.
        const manifest=JSON.parse(fs.readFileSync(path.join(root,'decks-manifest.json'),'utf8'));
        const files=(manifest.files||[]).map(f=>typeof f==='string'?f:f.path||f.name).filter(Boolean);
        assert(files.length,'empty deck manifest');
        const results=[];
        for(const filename of files){
            const input=fs.readFileSync(path.join(root,filename),'utf8');
            let rowCount=0,fieldCount=0,tableCount=0,existingCount=0,residualCount=0,structureErrors=0;
            let pending=[],samples=[];
            async function flush(){
                if(!pending.length)return;
                const result=await page.evaluate(records=>{
                    const excluded='table,pre,code,script,style,textarea,svg,math,.mk-io-wrapper,.mk-pdf-annotation-icon';
                    const block='ul,ol,li,div,p,section,article,header,footer,aside,main,details,summary,h1,h2,h3,h4,h5,h6,hr,blockquote,figure,figcaption';
                    const explicit=t=>/^\s*\|[\s\S]*\|\s*$/.test(t);
                    const sep=t=>/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(t)&&t.includes('|');
                    function candidates(root){
                        const found=[];
                        for(const host of [root,...root.querySelectorAll('*')]){
                            if(host.closest(excluded))continue;
                            let rows=[],line='';
                            function flush(){rows.push(line);line='';for(let i=0;i+1<rows.length;i++){
                                if((explicit(rows[i])&&explicit(rows[i+1]))||(rows[i].includes('|')&&sep(rows[i+1]))) {
                                    found.push(rows[i].trim().slice(0,140));break;
                                }
                            }rows=[];}
                            for(const n of host.childNodes){
                                if(n.nodeType===3){const p=(n.nodeValue||'').split(/\r\n|\r|\n/);line+=p[0];for(const t of p.slice(1)){rows.push(line);line=t;}}
                                else if(n.nodeName==='BR'){rows.push(line);line='';}
                                else if(n.nodeType===1&&(n.matches(excluded+','+block)||n.querySelector('br,table,ul,ol,li,div,p,section,article,pre,.mk-io-wrapper'))){flush();}
                                else if(n.nodeType===1)line+=n.textContent;
                            }flush();
                        }
                        return found;
                    }
                    const out={converted:0,existing:0,residual:0,structureErrors:0,samples:[]};
                    for(const record of records){
                        const root=document.createElement('div');root.innerHTML=record.html;
                        const li=root.querySelectorAll('li').length,ul=root.querySelectorAll('ul,ol').length,existing=root.querySelectorAll('table').length;
                        const converted=globalThis.renderAudit(root);
                        out.converted+=converted;out.existing+=existing;
                        if(root.querySelectorAll('li').length!==li||root.querySelectorAll('ul,ol').length!==ul||root.querySelectorAll('table').length!==existing+converted)out.structureErrors++;
                        const left=candidates(root);
                        out.residual+=left.length;
                        if(left.length&&out.samples.length<10)out.samples.push({id:record.id,field:record.field,rows:left.slice(0,3)});
                    }return out;
                },pending);
                tableCount+=result.converted;existingCount+=result.existing;residualCount+=result.residual;structureErrors+=result.structureErrors;
                samples.push(...result.samples.slice(0,Math.max(0,20-samples.length)));pending=[];
            }
            for(const fields of readRows(input)){
                if(!fields.length||fields[0].startsWith('#'))continue;
                rowCount++;
                const isLogseq=fields.length>=5&&/^[0-9a-fA-F]{8}-/.test(fields[1]||fields[2]||'');
                const indices=isLogseq?[3,4,5]:fields.map((_,i)=>i).slice(1);
                for(const field of indices){
                    const html=fields[field]||'';
                    if(!html.includes('|'))continue;
                    fieldCount++;pending.push({id:fields[1],field,html});
                    if(pending.length>=24)await flush();
                }
            }
            await flush();
            const result={filename,rowCount,fieldCount,tableCount,existingCount,residualCount,structureErrors,samples};
            results.push(result);console.log(JSON.stringify(result));
        }
        console.log('FULL_AUDIT '+JSON.stringify(results));
        assert(results.every(r=>r.structureErrors===0),'list/table structure regression');
        assert(results.every(r=>r.residualCount===0),'raw table candidates remain; inspect samples');
    } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1});

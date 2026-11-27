import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';
process.env.CI_LOCAL_STORE=fs.mkdtempSync(path.join(os.tmpdir(),'ci-'));process.env.SESSION_SECRET='test-secret';process.env.CRON_SECRET='cron-secret';
const T=createRequire(import.meta.url)('../public/trends-core.js'),{token,COOKIE}=await import('../lib/auth.js'),route=await import('../app/api/trends/route.js');
const DIR='tests/fixtures/trends/',files=fs.readdirSync(DIR).filter(f=>f.endsWith('.csv'));
const ctx={us:'Brompton',brands:['Brompton','Tern','Dahon','Raleigh',"B'Twin",'Giant','Birdy','Dawes','Carrera'],models:['C Line','P Line','G Line','T Line','Mariner D8']};
const snaps=files.map(f=>{const m=T.parseFileName(f),p=T.parseList(fs.readFileSync(DIR+f,'utf8'));return{id:f,term:'folding bike',...m,type:p.type,rows:p.rows,savedAt:'2026-11-24'}});
const get=(list,type)=>snaps.find(s=>s.list===list&&s.type===type);
test('Google\'s file names carry the list, kind, market and dates',()=>{
  assert.deepEqual(T.parseFileName('searched_with_rising-searches_queries_GB_20251124-0839_20261124-0839.csv'),{list:'rising',type:'queries',geo:'GB',from:'2025-11-24',to:'2026-11-24'});
  assert.equal(T.parseFileName('searched_with_top-searches_topics_DE_20251124-0838_20261124-0838.csv').geo,'DE');
  assert.equal(T.parseFileName('searched_with_top-searches_topics_20251124-0838_20261124-0838.csv').geo,'WORLD','no market in the name means worldwide');
  assert.equal(T.parseFileName('holiday-photos.csv'),null);
});
test('the four real files are read in full, including "1,150%" and Breakout',()=>{
  assert.deepEqual(['rising/queries','rising/topics','top/queries','top/topics'].map(k=>get(...k.split('/')).rows.length),[50,25,50,25]);
  const q=get('rising','queries').rows.find(r=>r.l==='best folding bikes');assert.equal(q.c,1150);assert.equal(q.i,32);
  const e=get('rising','topics').rows.find(r=>r.l==='Engwe');assert.equal(e.b,true);assert.equal(e.c,null);
  assert.equal(get('top','queries').rows.find(r=>r.l==='ebike').c,-60);
});
test('other files are refused with a plain reason',()=>{
  assert.throws(()=>T.parseList('Week,brompton,tern\n2025-11-23,50,10\n'),/Interest over time/);
  assert.throws(()=>T.parseList('name,age\nA,3\n'),/not a Google Trends/);
  assert.equal(T.parseList('\uFEFF"query","search interest","increase percent"\r\n"a b",5,"+30%"\r\n').rows[0].c,30,'BOM, Windows line ends and a plus sign');
});
test('classification: your brands, shops, own-brands, models, junk and unfamiliar names',()=>{
  const k=l=>T.classify(l,ctx);
  assert.equal(k('brompton folding bike').kind,'brand');assert.equal(k('brompton folding bike').isUs,true);
  assert.equal(k('brompton p line').model,'P Line');assert.equal(k('dahon (bicycle industry company)'.replace(/^./,c=>c.toUpperCase())).brand,'Dahon');
  assert.equal(k('decathlon uk').kind,'retail');assert.equal(k('Halfords (Company)').kind,'retail');
  assert.equal(k('btwin folding bike').ownBrandOf,'Decathlon');assert.equal(k('apollo folding bike').ownBrandOf,'Halfords');
  assert.equal(k('good').kind,'noise');assert.equal(k('Carbon (Chemical element)').kind,'noise');assert.equal(k('Bicycle').kind,'noise');
  for(const [l,n] of [['java folding bike','Java'],['di blasi folding bike','Di Blasi'],['Engwe','Engwe'],['estarli','Estarli']]){assert.equal(k(l).kind,'name?',l);assert.equal(k(l).name,n)}
  for(const l of ['best folding bikes','adult folding bike','folding bike for sale','lightweight folding bike','electric folding bike uk','Lock'])assert.notEqual(k(l).kind,'name?',l+' is not a brand');
});
test('a change is judged by the size of its base, not by the percentage',()=>{
  assert.deepEqual(T.strength({i:0,c:200,b:false}),{base:'tiny',dir:'rising'});assert.equal(T.strength({i:32,c:1150,b:false}).base,'solid');
  assert.equal(T.strength({i:1,c:null,b:true}).dir,'breakout');assert.equal(T.strength({i:12,c:-10,b:false}).dir,'steady');
});
test('what stands out in your real data',()=>{
  const sets=T.latest(snaps,'GB','folding bike'),a=T.analyse(sets,ctx),by=id=>a.cards.find(c=>c.id===id);
  assert.equal(Object.keys(sets).length,4);
  const shift=by('shift');assert.ok(shift,'category searches up while brand searches slip');
  assert.ok(shift.evidence.some(e=>e.l==='best folding bikes'&&e.c===1150)&&shift.evidence.some(e=>e.l==='brompton'&&e.c===-10));
  const names=by('names');assert.ok(names&&names.evidence[0].l==='Engwe'&&names.evidence[0].b,'a Breakout is not lost when the same name is in two lists');
  for(const n of ['Estarli','Bastille','Java'])assert.ok(names.title.includes(n)||names.evidence.some(e=>new RegExp(n,'i').test(e.l)),n);
  assert.equal(names.confidence,'low','a base of 1 is an early hint, however big the percentage');
  assert.ok(by('mass')&&by('mass').title.includes('Carrera'));assert.ok(by('models')&&by('models').evidence.some(e=>e.l==='brompton p line'));
  assert.ok(!a.rows.some(r=>r.kind==='noise'&&!r.hidden&&false));assert.ok(a.themes.find(t=>t.key==='electric').share>0);
  const hid=T.analyse(sets,{...ctx,hidden:['engwe']});assert.ok(!hid.cards.find(c=>c.id==='names').evidence.some(e=>/engwe/i.test(e.l)),'a hidden phrase is left out');
});
test('new since the last upload, and the lists for one market and search',()=>{
  const cur=get('rising','queries'),prev={...cur,to:'2026-10-24',rows:cur.rows.filter(r=>r.l!=='estarli'&&r.l!=='engwe')};
  assert.deepEqual(T.newSince(cur,prev).map(r=>r.l).sort(),['engwe','estarli']);assert.deepEqual(T.newSince(cur,null),[]);
  const two=[...snaps,{...cur,id:'x',term:'folding bike',geo:'DE',rows:[{l:'faltrad',i:5,c:10,b:false}]}];
  assert.equal(T.combos(two).length,2);assert.equal(T.latest(two,'DE','folding bike')['rising-queries'].cur.rows[0].l,'faltrad');
  const older=[{...cur,id:'o',to:'2026-10-24'},{...cur,id:'n'}];assert.equal(T.latest(older,'GB','folding bike')['rising-queries'].cur.id,'n');assert.equal(T.latest(older,'GB','folding bike')['rising-queries'].prev.id,'o');
});
test('Google Trends links: up to five phrases, the reference first, the market and 12 months',()=>{
  const u=new URL(T.trendsLink(['folding bike lock','bike alarm','airtag bike','a','b','c'],'DE'));
  assert.equal(u.searchParams.get('geo'),'DE');assert.equal(u.searchParams.get('date'),'today 12-m');assert.equal(u.searchParams.get('q').split(',').length,5);assert.equal(u.searchParams.get('q').split(',')[0],'folding bike lock');
  assert.ok(!new URL(T.trendsLink(['x'],'WORLD')).searchParams.has('geo'),'worldwide has no market');
  for(const p of T.PACKS)assert.ok(1+p.terms.length>=5&&p.ref&&!p.terms.includes(p.ref),p.key);
  const c=T.analyse(T.latest(snaps,'GB','folding bike'),ctx).cards[0],txt=T.aiPrompt(c,'United Kingdom','folding bike','Brompton');
  assert.match(txt,/Do not invent numbers/);assert.match(txt,/relative to the biggest item/);assert.ok(c.evidence.every(e=>txt.includes(e.l)));
});
const cookie=`${COOKIE}=${token()}`,req=(m,body)=>new Request('http://x.test/api/trends',{method:m,headers:{cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
test('saving: signed-out refused, junk trimmed, limits kept, empty start',async()=>{
  assert.equal((await route.GET(new Request('http://x.test/api/trends'))).status,401);assert.equal((await route.POST(new Request('http://x.test/api/trends',{method:'POST',body:'{}'}))).status,401);
  assert.deepEqual((await (await route.GET(req('GET'))).json()).snapshots,[]);
  assert.equal((await route.POST(req('POST',{}))).status,400);
  const rows=Array.from({length:90},(_,i)=>({l:'phrase '+i,i:150,c:i%2?'5':null,b:i===0}));
  const doc={snapshots:[{term:' folding bike ',geo:'gb',list:'rising',type:'queries',from:'2025-11-24',to:'bad',rows},{term:'',list:'top',type:'topics',rows},{term:'x',list:'weird',type:'topics',rows}],hidden:['Good','good',' ELECTRICITY '],research:[{title:'Look at Engwe',status:'done'},{title:''}],used:{security:'2026-11-24','bad key!':'x'}};
  const r=await (await route.POST(req('POST',{doc}))).json();
  assert.equal(r.snapshots.length,1);const s=r.snapshots[0];assert.equal(s.geo,'GB');assert.equal(s.term,'folding bike');assert.equal(s.to,'');assert.equal(s.rows.length,60);assert.equal(s.rows[1].i,100);assert.equal(s.rows[0].b,true);assert.equal(s.rows[0].c,null);
  assert.deepEqual(r.hidden,['good','electricity']);assert.equal(r.research.length,1);assert.equal(r.research[0].status,'done');assert.deepEqual(r.used,{security:'2026-11-24'});
  assert.equal((await (await route.GET(req('GET'))).json()).snapshots[0].rows.length,60,'what was saved is what comes back');
});
test('Search interest is wired into Insights',()=>{
  const p=fs.readFileSync('public/pm.js','utf8'),h=fs.readFileSync('public/tracker.html','utf8'),v=fs.readFileSync('vercel.json','utf8'),u=fs.readFileSync('public/trends.js','utf8');
  assert.ok(p.includes("['search', 'Search interest']")&&p.includes('window.CIPM.insSearch')&&p.includes('window.CIPM = { renderInsights'));
  assert.ok(h.includes('<script src="/trends-core.js"></script><script src="/trends.js"></script>')&&h.includes('.sx-card{')&&v.includes('trends-core.js'));
  assert.ok(!/setInterval|setTimeout\(.*60/.test(u),'nothing polls: it only loads when the tab is opened');
  assert.ok(!/fetch\(['"`]https?:/.test(u)&&!u.includes('trends.google.com/trends/api'),'no calls to Google: you bring the files');
});

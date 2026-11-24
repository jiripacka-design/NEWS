import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import writeXlsxFile from 'write-excel-file/node';
import readXlsxFile from 'read-excel-file/node';
const require=createRequire(import.meta.url),K=require('../public/collect.js'),X=require('../public/excel.js');
const now=b=>({Tern:{hq:'Taipei, Taiwan',units:65000,regionUS:'US',na:['revenueGBPm']}}[b]||{});
const prods=[
  {id:'a1',brand:'Brompton',model:'C Line',category:'Folding bike',priceGBP:1399,weightKg:11.35,foldH:58.5,foldW:56.5,foldL:27,gears:'4-speed',url:'https://www.brompton.com/x#tech'},
  {id:'b1',brand:'Birdy',model:'P45',category:'Folding bike',priceGBP:2199,na:['fork','fold','rollerWheels']},
];
const roundTrip=async sheets=>readXlsxFile(await writeXlsxFile(X.toWriteData(sheets)).toBuffer());
test('columns: the same keys the import reads, fold as three columns, id last, no repeats',()=>{
  const c=X.modelColumns(K);
  assert.deepEqual(c.slice(0,3),['brand','model','category']);assert.equal(c[c.length-1],'id');
  for(const k of ['priceGBP','weightKg','foldH','foldW','foldL','url','sourceUrl','notes','rollerWheels'])assert.ok(c.includes(k),k);
  assert.ok(!c.includes('fold'));assert.equal(new Set(c).size,c.length);
  assert.ok(X.brandColumns(K).includes('units')&&X.brandColumns(K).includes('regionEMEA'));
});
test('the workbook shows gaps as blank cells and closed gaps as "Not published", with a row to start from for brands with no models',()=>{
  const s=X.modelSheet(prods,['Brompton','Birdy','Strida'],K),col=k=>s.header.indexOf(k),row=m=>s.rows.find(r=>r[col('model')]===m);
  assert.equal(row('P45')[col('fork')],X.NP);assert.equal(row('P45')[col('foldH')],X.NP,'a closed "fold" closes all three columns');
  assert.equal(row('P45')[col('weightKg')],null,'a real gap stays blank');assert.equal(row('C Line')[col('weightKg')],11.35);
  const strida=s.rows.find(r=>r[col('brand')]==='Strida');assert.ok(strida&&strida[col('model')]===null);
  assert.equal(X.brandSheet(['Tern'],now,K).rows[0][X.brandColumns(K).indexOf('units')],65000);
});
test('a real .xlsx file round-trips: nothing is lost, nothing is invented',async()=>{
  const sheets=await roundTrip([X.modelSheet(prods,['Brompton','Birdy'],K),X.brandSheet(['Tern'],now,K),X.readmeSheet(K)]);
  assert.deepEqual(sheets.map(s=>s.sheet),['Models','Brands','Read me']);
  const r=X.recordsFromSheets(sheets,K);
  assert.equal(r.products.length,2);assert.equal(r.brands.length,1);assert.equal(r.warnings.length,0);
  const c=r.products.find(p=>p.model==='C Line');assert.equal(c.weightKg,11.35);assert.equal(c.url,'https://www.brompton.com/x#tech');assert.equal(c.id,'a1');
  const p45=r.products.find(p=>p.model==='P45');assert.equal(p45.fork,'Not published');assert.ok(!('weightKg' in p45),'blank cells are left out');
  // and through Collect data's own reader, against the models already in the app
  const out=K.readInput(r.text,{}),rec=out.recs.find(x=>x.values.weightKg===11.35);rec.match=prods[0];
  assert.equal(K.diffRecord(rec,prods[0]).filter(d=>d.status==='new').length,0,'an unchanged workbook proposes no changes');
  const bi=out.recs.find(x=>/P45/.test(x.model||''));bi.match=prods[1];
  assert.deepEqual(K.emptyFor(bi),[],'fields already closed as not published are not offered again');
});
test('what you type in Excel arrives as proposed changes',async()=>{
  const s=X.modelSheet(prods,['Brompton','Birdy'],K),col=k=>s.header.indexOf(k),r=s.rows.find(x=>x[col('model')]==='P45');
  r[col('weightKg')]=11.9;r[col('grips')]='Not published';r[col('lastVerified')]=new Date('2026-11-18T00:00:00Z');r[col('launch')]=new Date('2024-03-01T00:00:00Z');
  r[col('gears')]=' 8-speed ';
  const data=X.toWriteData([s]);data[0].data[s.rows.indexOf(r)+1][col('lastVerified')]={value:r[col('lastVerified')],format:'yyyy-mm-dd'};data[0].data[s.rows.indexOf(r)+1][col('launch')]={value:r[col('launch')],format:'yyyy'};
  const sheets=await readXlsxFile(await writeXlsxFile(data).toBuffer()),rec=X.recordsFromSheets(sheets,K).products.find(p=>p.model==='P45');
  assert.equal(rec.weightKg,11.9);assert.equal(rec.gears,'8-speed','spaces are trimmed');assert.equal(rec.lastVerified,'2026-11-18','a date cell becomes text');assert.equal(rec.launch,'2024','a date in the launch column keeps just the year');
  const got=K.readInput(JSON.stringify({products:[rec]}),{}).recs[0];got.match=prods[1];
  assert.equal(got.values.weightKg,11.9);assert.ok(K.emptyFor(got).includes('grips'),'"Not published" in a cell offers to close that gap');
});
test('sheets that are not data are ignored, and unknown columns are reported not guessed',()=>{
  const r=X.recordsFromSheets([{sheet:'Read me',data:[['hello'],['brand is here but not a header']]},{sheet:'Models',data:[['Colour of my pen','brand','model','weightKg'],['red','Tern','Link B7',12.2],['x','Tern',null,5],[null,null,null,null]]}],K);
  assert.equal(r.products.length,1);assert.equal(r.products[0].weightKg,12.2);assert.match(r.warnings[0],/Colour of my pen/);
  assert.equal(X.recordsFromSheets([],K).products.length,0);
});
test('Excel is wired in: buttons, on-demand libraries, no-cache header',()=>{
  const fs=require('node:fs'),c=fs.readFileSync('public/collect.js','utf8'),h=fs.readFileSync('public/tracker.html','utf8'),v=fs.readFileSync('vercel.json','utf8');
  for(const k of ['id="clXlsx"','downloadWorkbook','loadWorkbook','.xlsx'])assert.ok(c.includes(k),k);
  assert.ok(h.includes('<script src="/excel.js"></script>')&&v.includes('excel.js'));
  assert.ok(fs.existsSync('public/vendor/write-excel-file.min.js')&&fs.existsSync('public/vendor/read-excel-file.min.js'));
  assert.ok(!h.includes('write-excel-file.min.js'),'the libraries are loaded only when a button is pressed');
});

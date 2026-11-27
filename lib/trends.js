/* Search interest data (v3.16.0): the Google Trends lists you uploaded, the phrases you hid, the research list.
   One small JSON file. Everything is checked and trimmed here before it is stored. */
export const EMPTY={version:1,updatedAt:null,snapshots:[],hidden:[],research:[],used:{}};
const LIMIT={snapshots:160,rows:60,hidden:400,research:200};
const str=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v):'';
const int=(v,lo,hi)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):null};
export function cleanTrends(d){
  d=d&&typeof d==='object'?d:{};
  const snapshots=(Array.isArray(d.snapshots)?d.snapshots:[]).map(s=>{
    if(!s||typeof s!=='object')return null;
    const list=s.list==='top'?'top':s.list==='rising'?'rising':'',type=s.type==='topics'?'topics':s.type==='queries'?'queries':'';
    const rows=(Array.isArray(s.rows)?s.rows:[]).slice(0,LIMIT.rows).map(r=>{const l=str(r&&r.l,120);return l?{l,i:int(r.i,0,100)??0,c:r.b?null:int(r.c,-100,1e7),b:!!r.b}:null}).filter(Boolean);
    const geo=str(s.geo,12).toUpperCase().replace(/[^A-Z0-9-]/g,'')||'WORLD',term=str(s.term,80);
    return list&&type&&term&&rows.length?{id:str(s.id,40)||Math.random().toString(36).slice(2,12),savedAt:str(s.savedAt,40),term,geo,from:day(s.from),to:day(s.to),list,type,file:str(s.file,140),rows}:null;
  }).filter(Boolean).slice(-LIMIT.snapshots);
  const research=(Array.isArray(d.research)?d.research:[]).map(r=>r&&str(r.title,160)?{id:str(r.id,40)||Math.random().toString(36).slice(2,12),at:str(r.at,40),title:str(r.title,160),why:str(r.why,400),evidence:str(r.evidence,600),geo:str(r.geo,12),term:str(r.term,80),status:r.status==='done'?'done':'open',note:str(r.note,400)}:null).filter(Boolean).slice(-LIMIT.research);
  const used={};if(d.used&&typeof d.used==='object')for(const [k,v] of Object.entries(d.used).slice(0,40))if(/^[a-z0-9-]{1,30}$/.test(k))used[k]=str(v,40);
  return{version:1,updatedAt:new Date().toISOString(),snapshots,hidden:[...new Set((Array.isArray(d.hidden)?d.hidden:[]).map(x=>str(x,120).toLowerCase()).filter(Boolean))].slice(0,LIMIT.hidden),research,used};
}

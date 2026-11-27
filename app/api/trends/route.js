import {authorised} from '../../../lib/auth.js';
import {paths,readJson,writeJson} from '../../../lib/store.js';
import {EMPTY,cleanTrends} from '../../../lib/trends.js';
// Search interest: GET -> the saved Google Trends lists, hidden phrases and research list.
// POST {doc} -> replaces it (checked and trimmed). Used by hand, once a week at most; nothing runs by itself.
const noStore={'cache-control':'private, no-store'};
export async function GET(req){
  if(!authorised(req))return Response.json({error:'Unauthorized'},{status:401});
  return Response.json(await readJson(paths.trends,EMPTY),{headers:noStore});
}
export async function POST(req){
  if(!authorised(req))return Response.json({error:'Unauthorized'},{status:401});
  const b=await req.json().catch(()=>null);if(!b||typeof b.doc!=='object')return Response.json({error:'Send {doc}'},{status:400});
  return Response.json(await writeJson(paths.trends,cleanTrends(b.doc)),{headers:noStore});
}

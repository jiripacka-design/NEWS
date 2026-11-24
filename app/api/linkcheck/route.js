import {authorised} from '../../../lib/auth.js';
import {checkLink} from '../../../lib/links.js';
// POST {url} -> what is wrong with a model's page link (see lib/links.js). Manual use only; nothing is saved.
export const maxDuration=30;
export async function POST(req){
  if(!authorised(req))return Response.json({error:'Unauthorized'},{status:401});
  const b=await req.json().catch(()=>({})),u=String(b.url||'').slice(0,1000);
  if(!u)return Response.json({error:'Give a link'},{status:400});
  return Response.json(await checkLink(u),{headers:{'cache-control':'private, no-store'}});
}

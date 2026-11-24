import test from 'node:test';
import assert from 'node:assert/strict';
import {redirectKind,findSlugLinks,specAnchor} from '../lib/extract.js';
import {checkLink} from '../lib/links.js';
const B='https://www.ternbicycles.com';
// The real case: a wrong number in the address sends you to the general list page.
const LIST=`<html><body><a href="/uk/bikes/473/link-c8">Link C8</a><a href="/uk/bikes/475/link-b7?x=1">Link B7</a><a href="/uk/bikes/475/link-d7i">D7i</a><a href="https://other.com/uk/bikes/9/link-b7">x</a></body></html>`;
const SPECS=`<html><body><section id="tech_specs"><table><tr><th>Weight</th><td>12.2 kg</td></tr><tr><th>Wheel size</th><td>20"</td></tr><tr><th>Gears</th><td>7-speed</td></tr><tr><th>Brakes</th><td>V-brake</td></tr></table></section></body></html>`;
const reply=(url,html,status=200)=>({ok:status<400,status,url,text:async()=>html});
const fake=map=>async u=>{const k=String(u).split('#')[0];if(!(k in map))throw new Error('unexpected '+k);return map[k]};
test('redirectKind tells a general list page from a moved page',()=>{
  assert.equal(redirectKind(B+'/uk/bikes/471/link-b7',B+'/uk/bikes'),'to-listing');
  assert.equal(redirectKind(B+'/uk/bikes/471/link-b7',B+'/'),'to-listing');
  assert.equal(redirectKind(B+'/uk/bikes/475/link-b7#tech_specs',B+'/uk/bikes/475/link-b7'),'same','a #section is not part of the address');
  assert.equal(redirectKind(B+'/uk/bikes/475/link-b7',B+'/uk/bikes/475/link-b7/'),'same');
  assert.equal(redirectKind(B+'/uk/bikes/471/link-b7',B+'/uk/bikes/475/link-b7'),'moved');
  assert.equal(redirectKind(B+'/a/b',  'https://elsewhere.com/a/b'),'other-site');
});
test('findSlugLinks finds the page with the same name on a list page, same site only',()=>{
  assert.deepEqual(findSlugLinks(LIST,B+'/uk/bikes','link-b7','/uk/bikes/471/link-b7'),[B+'/uk/bikes/475/link-b7']);
  assert.deepEqual(findSlugLinks(LIST,B+'/uk/bikes','nothing-here','/x'),[]);
  assert.equal(specAnchor(SPECS),'tech_specs');assert.equal(specAnchor('<div id="menu"></div>'),'');
});
test('checkLink: the Tern case is detected, repaired and verified',async()=>{
  const f=fake({[B+'/uk/bikes/471/link-b7']:reply(B+'/uk/bikes',LIST),[B+'/uk/bikes/475/link-b7']:reply(B+'/uk/bikes/475/link-b7',SPECS)});
  const r=await checkLink(B+'/uk/bikes/471/link-b7',f);
  assert.equal(r.ok,false);assert.equal(r.kind,'to-listing');assert.equal(r.verified,true);
  assert.equal(r.suggestion,B+'/uk/bikes/475/link-b7#tech_specs','the repaired link goes straight to the spec section');
  assert.ok(r.specLines>=3);
});
test('checkLink: no repair is invented when the list page does not have the model',async()=>{
  const r=await checkLink(B+'/uk/bikes/471/link-zz',fake({[B+'/uk/bikes/471/link-zz']:reply(B+'/uk/bikes','<html><a href="/uk/bikes/1/other">o</a></html>')}));
  assert.equal(r.kind,'to-listing');assert.equal(r.suggestion,'');assert.equal(r.verified,false);
});
test('checkLink: good page, page without specs, blocked and broken links',async()=>{
  const u=B+'/uk/bikes/475/link-b7';
  const ok=await checkLink(u,fake({[u]:reply(u,SPECS)}));assert.equal(ok.ok,true);assert.equal(ok.kind,'ok');assert.match(ok.message,/#tech_specs/);
  assert.equal((await checkLink(u+'#tech_specs',fake({[u]:reply(u,SPECS)}))).message.includes('Adding #'),false,'no hint when the link already has the anchor');
  const no=await checkLink(u,fake({[u]:reply(u,'<html><body>Loading…</body></html>')}));assert.equal(no.kind,'no-specs');
  assert.equal((await checkLink(u,fake({[u]:reply(u,'',403)}))).kind,'blocked');
  assert.equal((await checkLink(u,fake({[u]:reply(u,'',404)}))).kind,'error');
  assert.equal((await checkLink(u,async()=>{throw new Error('boom')})).kind,'error');
  assert.equal((await checkLink('http://insecure.example/x',fake({}))).kind,'invalid');
});

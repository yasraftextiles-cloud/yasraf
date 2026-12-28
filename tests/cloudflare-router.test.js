import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../cloudflare/router.js';
const calls = [];
const ctx = { waitUntil() {} };
const origin = 'https://preview.example';
const assets = { fetch: async request => {
  const path = new URL(request.url).pathname;
  calls.push(['asset',path,request.method]);
  if (['/products/actual.webp','/assets/index.js','/index.html','/__spa-shell.html','/sitemap.xml'].includes(path))
    return new Response(request.method === 'HEAD' ? null : path, {status:200});
  return new Response(null,{status:404});
}};
const handlers = Object.fromEntries(['sitemap','feed','seo'].map(name => [name, async req => {
  const url = new URL(req.url); calls.push([name,url.pathname,url.search]);
  return new Response(req.method === 'HEAD' ? null : name,{status: url.pathname === '/nonsense' ? 404 : 200});
}]));
for(const name of ['checkout','track']) handlers[name] = async (payload,ip,auth,context) => {
  calls.push([name,payload,ip,auth,context]); return {status:200,data:{success:true}};
};
const route = createRouter(handlers);
const call = (path,options) => route(new Request(origin+path,options),{ASSETS:assets},ctx);
test('both transactional path pairs dispatch directly with verified platform IP',async()=>{
  for (const [path,name] of [['/api/checkout','checkout'],['/.netlify/functions/checkout','checkout'],['/api/track','track'],['/.netlify/functions/track-order','track']]) {
    const response=await call(path,{method:'POST',headers:{'CF-Connecting-IP':'203.0.113.1','x-forwarded-for':'203.0.113.2','authorization':'Bearer sandbox'},body:JSON.stringify({package:'3pc'})});
    assert.equal(response.status,200);assert.deepEqual(calls.at(-1),[name,{package:'3pc'},'203.0.113.1','Bearer sandbox',ctx]);
    assert.equal(response.headers.get('cache-control'),'no-store');
  }
});
test('method gate, bad JSON and untrusted IP never invoke checkout',async()=>{
  const count=calls.length;
  assert.equal((await call('/api/checkout')).status,405);
  assert.equal((await call('/api/checkout',{method:'OPTIONS'})).status,204);
  assert.equal((await call('/api/checkout',{method:'POST',body:'bad'})).status,400);
  assert.equal((await call('/api/checkout',{method:'POST',headers:{'x-forwarded-for':'203.0.113.2'},body:'{}'})).status,400);
  assert.equal(calls.length,count);
});
test('dynamic XML and legacy direct endpoints beat static snapshot',async()=>{
  for (const [path,name] of [['/sitemap.xml','sitemap'],['/google-shopping.xml','feed'],['/.netlify/functions/sitemap','sitemap'],['/.netlify/functions/google-shopping','feed']]) {
    assert.equal(await (await call(path)).text(),name);
    assert.deepEqual(calls.at(-1),[name,path,'']);
  }
});
test('product photos, selected package and legacy routes retain their semantics',async()=>{
  assert.equal(await (await call('/products/actual.webp')).text(),'/products/actual.webp');
  await call('/products/ivory-roselle?package=3pc');
  assert.deepEqual(calls.at(-1),['seo','/products/ivory-roselle','?package=3pc']);
  await call('/product/legacy?package=2pc');
  assert.deepEqual(calls.at(-1),['seo','/product/legacy','?package=2pc']);
  assert.equal((await call('/products/missing.webp')).status,404);
});
test('utility routes are noindex, unknown route 404, unknown API never HTML',async()=>{
  const privatePage=await call('/admin/products');
  assert.equal(await privatePage.text(),'/__spa-shell.html');
  assert.equal(privatePage.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal((await call('/nonsense')).status,404);
  assert.equal((await call('/api/unknown')).status,404);
});
test('HEAD preserves semantics without response body',async()=>{
  const response=await call('/account',{method:'HEAD'});
  assert.equal(await response.text(),'');assert.deepEqual(calls.at(-1),['asset','/__spa-shell.html','HEAD']);
});

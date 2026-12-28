import { pathToFileURL, fileURLToPath } from 'node:url';
const { Miniflare } = await import(process.env.MINIFLARE_ENTRY ? pathToFileURL(process.env.MINIFLARE_ENTRY).href : 'miniflare');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const product={id:'11111111-1111-4111-8111-111111111111',slug:'sandbox-dress',title:'Sandbox Dress',category:'ready-to-wear',category_label:'Ready to Wear',is_published:true,price:2699,original_price:2999,package_mode:'both',description:'Sandbox product.',fabric:'Slub Silk',images:['/products/dress.webp'],sizes:['S'],colors:[{name:'Green'}],product_variants:[{id:'sandbox-variant',size:'S',color:'Green',price:2699,stock:2,sku:'FIXTURE-S'}]};
const post={id:'sandbox-post',slug:'sandbox-story',title:'Sandbox Story',excerpt:'Sandbox editorial',content_html:'<h2>Fixture heading</h2><p>Testing journal content.</p>',status:'published'};
const calls=[]; const orders=new Map();const mail=[];
const text=value=>({type:'text',value});
const mock=async req=>{
  const url=new URL(req.url);calls.push([req.method,url.hostname,url.pathname]);
  const res=(data,status=200)=>Response.json(data,{status});
  if(url.hostname==='api.resend.com' && url.pathname==='/emails'){
    mail.push(await req.json());return res({id:'sandbox-email'});
  }
  assert.equal(url.hostname,'sandbox.invalid');
  if(url.pathname==='/rest/v1/products'){
    const isSingle=(req.headers.get('accept')||'').includes('vnd.pgrst.object');
    const slug=url.searchParams.get('slug'); const id=url.searchParams.get('id');
    const list=(slug && slug!=='eq.'+product.slug)||(id && id!=='eq.'+product.id)?[]:[product];
    return res(isSingle?list[0]??null:list);
  }
  if(url.pathname==='/rest/v1/blog_posts'){
    const isSingle=(req.headers.get('accept')||'').includes('vnd.pgrst.object');
    const list=url.searchParams.get('slug') && url.searchParams.get('slug')!=='eq.'+post.slug?[]:[post];
    return res(isSingle?list[0]??null:list);
  }
  if(url.pathname==='/rest/v1/store_settings') return res({value:{free_shipping_threshold:10000,standard_fee:200}});
  if(url.pathname==='/rest/v1/rpc/create_order_checkout'){
    const {payload}=await req.json();
    const subtotal=payload.items[0].package_code==='2pc'?2499:2699;
    const id='sandbox-'+payload.items[0].package_code;
    const order={success:true,order_id:id,order_number:id,subtotal,shipping_fee:200,total:subtotal+200,items:[{title:product.title,package_code:payload.items[0].package_code,size:'S',color:'Green',quantity:1,unit_price:subtotal}]};
    orders.set(id,order);return res(order);
  }
  if(url.pathname==='/rest/v1/rpc/track_order_secure'){
    const body=await req.json();return res(orders.get(body.p_order_id)||{success:false});
  }
  throw Error('Unexpected outbound call '+url.pathname);
};
const mf=new Miniflare({
  workers:[{config:{name:'yasraf-sandbox-fixtures',compatibilityDate:'2026-12-17',compatibilityFlags:['nodejs_compat'],
  manifest:{mainModule:'worker.mjs',modulesRoot:'/tmp',modules:{'worker.mjs':{type:'esm',contents:readFileSync(new URL('./.generated/worker.mjs',import.meta.url),'utf8')}}},
  env:{ASSETS:{type:'assets'},SUPABASE_URL:text('https://sandbox.invalid'),SUPABASE_PUBLISHABLE_KEY:text('sb_publishable_sandbox_fixture'),SUPABASE_SERVICE_ROLE_KEY:text('fake-sandbox-service-key'),RESEND_API_KEY:text('fake-sandbox-mail-key'),YASRAF_SANDBOX_TRANSACTIONS:text('true')},
  assets:{directory:fileURLToPath(new URL('../dist',import.meta.url)),hasUserWorker:true,runWorkerFirst:true,htmlHandling:'none',notFoundHandling:'none'}
  },dev:{outboundService:{type:'fetcher',handler:mock},stripCfConnectingIp:false}}],port:0,enableDevRegistry:false,telemetry:{enabled:false},
});
try{
  const fetch=(path,init)=>mf.dispatchFetch('http://localhost'+path,init);
  for (const [path,pattern] of [['/products/sandbox-dress?package=2pc',/Rs\. 2,499/],['/products/sandbox-dress?package=3pc',/Rs\. 2,699/],['/blog/sandbox-story',/Fixture heading/],['/sitemap.xml',/products\/sandbox-dress/],['/google-shopping.xml',/2499\.00 PKR/]]) {
    const res=await fetch(path); const body=await res.text(); console.log(path,res.status);
    assert.equal(res.status,200);assert.match(body,pattern);assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');
  }
  const headers={'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.20'};
  for (const [path,pc,expected] of [['/api/checkout','2pc',2699],['/.netlify/functions/checkout','3pc',2899]]) {
    const res=await fetch(path,{method:'POST',headers,body:JSON.stringify({idempotency_key:'sandbox-checkout-fixture-00000000000000-'+pc,customer:{fullName:'Synthetic test',phone:'00000000000',address:'Not a real address',city:'Lahore'},items:[{package_code:pc,quantity:1}]})});
    const body=await res.json();console.log(path,res.status,body.total);
    assert.equal(res.status,200);assert.equal(body.total,expected);
  }
  for(const path of ['/api/track','/.netlify/functions/track-order']){
    const res=await fetch(path,{method:'POST',headers,body:JSON.stringify({orderId:'sandbox-3pc',trackingToken:'x'.repeat(32)})});
    console.log(path,res.status);assert.equal(res.status,200);
  }
  for(let i=0;i<20&&mail.length<2;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(mail.length,2);assert.ok(mail.some(m=>m.html.includes('3PC')));
  console.log('Synthetic mail messages:',mail.length,'outbound requests intercepted:',calls.length);
} finally { await mf.dispose(); }

import { pathToFileURL, fileURLToPath } from 'node:url';
const { Miniflare } = await import(process.env.MINIFLARE_ENTRY ? pathToFileURL(process.env.MINIFLARE_ENTRY).href : 'miniflare');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const mf = new Miniflare({
  workers:[{config:{name:'yasraf-sandbox',compatibilityDate:'2026-12-17',compatibilityFlags:['nodejs_compat'],
  manifest:{mainModule:'worker.mjs',modulesRoot:'/tmp',modules:{'worker.mjs':{type:'esm',contents:readFileSync(new URL('./.generated/worker.mjs',import.meta.url),'utf8')}}},
  env:{ASSETS:{type:'assets'}},
  assets:{directory:fileURLToPath(new URL('../dist',import.meta.url)),hasUserWorker:true,runWorkerFirst:true,htmlHandling:'none',notFoundHandling:'none'}
  }}],port:0,enableDevRegistry:false,telemetry:{enabled:false},
});
try {
  for (const [path,expected] of [['/',200],['/admin/products',200],['/products/unknown',503],['/google-shopping.xml',503],['/sitemap.xml',503],['/nonsense',404],['/api/checkout',405],['/.netlify/functions/checkout',405],['/api/track',405],['/.netlify/functions/track-order',405]]) {
    const r=await mf.dispatchFetch('http://localhost'+path);
    console.log(path,r.status,r.headers.get('x-robots-tag'));
    assert.equal(r.status,expected);
    assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
  }
} finally { await mf.dispose(); }

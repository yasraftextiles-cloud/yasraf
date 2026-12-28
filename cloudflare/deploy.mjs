// Deploy only the built storefront and Worker. Preserve secrets on Cloudflare.
import { readFile, readdir, lstat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const sha = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
await writeFile('dist/deployment.json', JSON.stringify({commit:sha}));
const ignored = new Set(['_headers','_redirects','groups_report.json','inventory_summary.json','gallery_preview.html','sitemap.xml']);
const manifest = {}, files = new Map();
const mime = {js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',json:'application/json',webmanifest:'application/manifest+json',txt:'text/plain',ico:'image/vnd.microsoft.icon',jpg:'image/jpeg',jpeg:'image/jpeg',mp4:'video/mp4',woff2:'font/woff2',woff:'font/woff',webm:'video/webm'};
for (const name of await readdir('dist',{recursive:true})) {
  const path='dist/'+name, stat=await lstat(path);
  if (stat.isDirectory() || ignored.has(name)) continue;
  assert(stat.isFile() && stat.size<=25*1024*1024 && !name.split('/').some(x=>x.startsWith('.')),name);
  const suffix=extname(name), ext=suffix.slice(1).toLowerCase();
  const hash=createHash('sha256').update(await readFile(path)).update(suffix).digest('hex').slice(0,32);
  files.set(hash,{path,type:mime[ext] || (['png','avif','gif','webp'].includes(ext)?'image/'+ext:'application/octet-stream')});
  manifest['/'+name]={hash,size:stat.size};
}
for(const key of ['/index.html','/__spa-shell.html']) assert(manifest[key]);
const worker=await readFile('cloudflare/.generated/worker.mjs');
assert(worker.length && Object.keys(manifest).length<=20000);
console.log('Checked',Object.keys(manifest).length,'assets for',sha);
if (process.argv.includes('--check')) process.exit(0);

const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token,WORKERS_CI_BRANCH:branch}=process.env;
assert(account==='b73c637ee377b8c932933d572c043a18' && token && branch==='main','Expected Yasraf production CI');
const script='/scripts/yasraf-store';
async function api(path,method='GET',body,key=token){
  const headers={Authorization:'Bearer '+key};
  if(body && !(body instanceof FormData)){
    headers['Content-Type']='application/json';
    body=JSON.stringify(body);
  }
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers'+path,{method,headers,body});
  const data=await r.json();
  if(!r.ok || !data.success) throw Error(method+' '+path+' failed '+r.status+' '+data.errors?.map(e=>e.code));
  return data.result;
}
const settings=await api(script+'/settings');
const vars=settings.bindings.filter(b=>b.type==='plain_text');
for(const key of ['YASRAF_PRODUCTION','YASRAF_TRANSACTIONS_ENABLED']) assert(vars.some(b=>b.name===key && b.text==='true'));
assert(settings.bindings.some(b=>b.name==='SUPABASE_SERVICE_ROLE_KEY' && b.type==='secret_text'));
for(const name of ['VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY']) assert(vars.some(b=>b.name===name && b.text===process.env[name]));
const session=await api(script+'/assets-upload-session','POST',{manifest});
let jwt=session.buckets.length?null:session.jwt;
for(const bucket of session.buckets){
  const form=new FormData();
  for(const hash of bucket){
    const {path,type}=files.get(hash);
    form.append(hash,new Blob([(await readFile(path)).toString('base64')],{type}),hash);
  }
  const result=await api('/assets/upload?base64=true','POST',form,session.jwt);
  if(result?.jwt) jwt=result.jwt;
}
assert(jwt);
const latest=await fetch('https://api.github.com/repos/yasraftextiles-cloud/yasraf/git/ref/heads/main');
assert(latest.ok && (await latest.json()).object.sha===sha,'Refusing stale or unverifiable commit');
const metadata={main_module:'worker.mjs',compatibility_date:'2026-12-17',compatibility_flags:['nodejs_compat'],
  keep_bindings:['secret_text','plain_text'],bindings:[{type:'assets',name:'ASSETS'},
    ...['CHECKOUT_LIMIT','TRACK_LIMIT'].map((name,i)=>({name,type:'ratelimit',namespace_id:String(1001+i),simple:{limit:i?15:10,period:60}}))],
  assets:{jwt,config:{html_handling:'none',not_found_handling:'none',run_worker_first:['/','/index.html','/__spa-shell.html','/404.html']}},
  annotations:{'workers/message':'main '+sha}};
const form=new FormData();
form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
form.append('worker.mjs',new Blob([worker],{type:'application/javascript+module'}),'worker.mjs');
await api(script,'PUT',form);
console.log('Deployed yasraf-store',sha);

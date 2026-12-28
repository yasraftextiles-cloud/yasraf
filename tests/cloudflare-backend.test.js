import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCheckout, handleTrackOrder } from '../server/backendHandler.js';

test('successful sandbox checkout passes full asynchronous notification into waitUntil',async()=>{
  const saved = {success:true,order_id:'sandbox-order',order_number:'TEST-001',subtotal:4699,shipping_fee:200,total:4899,items:[{title:'Ivory sandbox',package_code:'3pc',quantity:1,unit_price:4699}]};
  const calls=[];
  const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:saved,error:null};}};
  let resolveNotify;
  const mailDone=new Promise(resolve=>{resolveNotify=resolve;});
  const pending=[];
  const payload={idempotency_key:'sandbox-idempotency-key-0000000000000000',customer:{fullName:'Test fixture',phone:'00000000000',address:'Sandbox',city:'Lahore'},items:[{package_code:'3pc',quantity:1}],paymentMethod:'cod'};
  const result=await handleCheckout(payload,'203.0.113.11',null,{
    client,waitUntil:p=>pending.push(p),notify:async data=>{calls.push(['notify',data]);await mailDone;return {success:true};}
  });
  assert.equal(result.status,200);assert.equal(result.data.total,4899);
  assert.equal(pending.length,1);assert.equal(calls[0][0],'create_order_checkout');
  assert.equal(calls[0][1].payload.client_ip,'203.0.113.11');
  assert.equal(calls[1][1].items[0].package_code,'3pc');
  let settled=false;pending[0].then(()=>{settled=true;});
  await Promise.resolve(); assert.equal(settled,false);
  resolveNotify(); await pending[0];assert.equal(settled,true);
});
test('tracking uses only provided verified IP and token against sandbox fixture',async()=>{
  const client={rpc:async(name,args)=>{
    assert.equal(name,'track_order_secure');assert.equal(args.p_client_ip,'203.0.113.12');
    assert.equal(args.p_tracking_token,'x'.repeat(32));return {data:{success:true,order_id:'sandbox-order'},error:null};
  }};
  const response=await handleTrackOrder({orderId:'sandbox-order',trackingToken:'x'.repeat(32)},'203.0.113.12',{client});
  assert.equal(response.status,200);
});

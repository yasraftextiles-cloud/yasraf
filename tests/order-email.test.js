import test from 'node:test';
import assert from 'node:assert/strict';
import {sendOrderNotificationEmail} from '../server/emailService.js';

const order = {order_id:'QA01',customer:{email:'buyer@example.invalid',fullName:'<b>QA</b>',address:'Private Address'},
  items:[{title:'Dress',size:'M',package_code:'3pc',quantity:1,line_total:4599}],subtotal:4599,shipping_fee:200,total:4799};
const env = {RESEND_API_KEY:'fixture'};
test('separate admin and buyer messages use stable, distinct order keys',async()=>{
  const calls=[];
  const request=async (_,options)=>{calls.push([options.headers['Idempotency-Key'],JSON.parse(options.body)]);return {ok:true}};
  for(let i=0;i<2;i++)assert.equal((await sendOrderNotificationEmail(order,{env,request})).success,true);
  assert.equal(calls[0][0],calls[2][0]);
  assert.notEqual(calls[0][0],calls[1][0]);
  assert.deepEqual(calls[0][1].to,['yasraftextiles@gmail.com']);
  assert.match(calls[0][1].html,/&lt;b&gt;/);
  const buyer=calls[1][1];
  assert.deepEqual(buyer.to,[order.customer.email]);
  assert.doesNotMatch(buyer.html,/Private Address/);
  for(const value of ['Thank you','QA01','4,799','3PC','Dress'])assert.ok(buyer.html.includes(value));
});
test('without email only admin gets the order',async()=>{
  let count=0;
  await sendOrderNotificationEmail({...order,customer:{}},{env,request:async()=>{count++;return {ok:true}}});
  assert.equal(count,1);
});
test('admin failure does not suppress receipt',async()=>{
  const result=await sendOrderNotificationEmail(order,{env,request:async(_,o)=>({ok:o.headers['Idempotency-Key'].endsWith('/customer'),status:403})});
  assert.equal(result.customer,true);
  assert.equal(result.admin,false);
});

import { createRouter } from './router.js';
import { handleCheckout, handleTrackOrder } from '../server/backendHandler.js';
import { makeSeoPageHandler, makeSitemapHandler, makeProductFeedHandler } from '../server/seo/handlers.js';
import { appShell } from '../server/seo/runtime.generated.js';

import { sendOrderNotificationEmail } from '../server/emailService.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/order-mail-check' && request.method === 'POST') {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request.headers.get('X-QA') || ''));
      if (Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('') !== 'cba05e6ff4ed6ede4d80e464ef13b5f20841c377e5142f40db0be793740e02ad') return new Response(null,{status:404});
      return Response.json(await sendOrderNotificationEmail({
        order_id:'TEST-YASRAF-3071',order_number:'TEST-YASRAF-3071 · DO NOT DISPATCH',
        customer:{fullName:'TEST ONLY — No shipment',email:'yasraftextiles@gmail.com',phone:'Test only',city:'Lahore',address:'Sample order only'},
        items:[{title:'Zarvella Noir (sample)',quantity:1,package_code:'3pc',size:'M',color:'Black',unit_price:4599,line_total:4599}],
        subtotal:4599,shipping_fee:200,total:4799
      },{env}));
    }
    if (url.hostname === 'www.yasraftextiles.com' || (url.hostname === 'yasraftextiles.com' && url.protocol === 'http:')) {
      url.protocol = 'https:';
      url.hostname = 'yasraftextiles.com';
      return Response.redirect(url.href, 308);
    }
    const preview = env.YASRAF_PRODUCTION !== 'true' || url.hostname !== 'yasraftextiles.com';
    const transactionsEnabled = preview ? env.YASRAF_SANDBOX_TRANSACTIONS === 'true' : env.YASRAF_TRANSACTIONS_ENABLED === 'true';
    const blocked = async () => ({ status:503, data:{ success:false, error:'Transactions are disabled for this preview.' } });
    const router = createRouter({
      checkout: transactionsEnabled
        ? (payload,ip,auth) => handleCheckout(payload,ip,auth,{env,waitUntil: promise => ctx.waitUntil(promise)})
        : blocked,
      track: transactionsEnabled
        ? (payload,ip) => handleTrackOrder(payload,ip,{env}) : blocked,
      seo: makeSeoPageHandler({template:appShell,builtConfig:{},env}),
      sitemap: makeSitemapHandler({builtConfig:{},env}),
      feed: makeProductFeedHandler({builtConfig:{},env}),
    }, { preview });
    return router(request,env,ctx);
  }
};

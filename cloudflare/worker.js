import { createRouter } from './router.js';
import { handleCheckout, handleTrackOrder } from '../server/backendHandler.js';
import { makeSeoPageHandler, makeSitemapHandler, makeProductFeedHandler } from '../server/seo/handlers.js';
import { appShell } from '../server/seo/runtime.generated.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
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

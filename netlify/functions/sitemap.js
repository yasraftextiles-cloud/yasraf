import { makeSitemapHandler } from '../../server/seo/handlers.js';
import { publicConfig } from '../../server/seo/runtime.generated.js';

export default makeSitemapHandler({ builtConfig: publicConfig });

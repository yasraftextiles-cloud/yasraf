import { makeProductFeedHandler } from '../../server/seo/handlers.js';
import { publicConfig } from '../../server/seo/runtime.generated.js';

export default makeProductFeedHandler({ builtConfig: publicConfig });

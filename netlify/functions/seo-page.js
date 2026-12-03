import { makeSeoPageHandler } from '../../server/seo/handlers.js';
import { appShell, publicConfig } from '../../server/seo/runtime.generated.js';

export default makeSeoPageHandler({ template: appShell, builtConfig: publicConfig });

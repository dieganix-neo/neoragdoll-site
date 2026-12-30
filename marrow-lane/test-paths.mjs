// Lets node find /marrow-lane/... the way a browser does.
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);
registerHooks({ resolve: (name, context, next) => next(/^\/marrow-lane\//.test(name) ? new URL('.' + name.replace(/\?.*/, ''), root).href : name, context) });

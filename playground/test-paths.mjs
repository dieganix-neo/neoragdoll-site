// Lets the tests load the page's own files in Node: /playground/x.js?v=1 is a file of this repository.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
export const root = join(dirname(new URL(import.meta.url).pathname), '..');
registerHooks({ resolve(name, context, next) { return name.startsWith('/') && !name.startsWith(root) ? { url: pathToFileURL(join(root, name.split('?')[0])).href, format: 'module', shortCircuit: true } : next(name, context); } });
export const wasm = join(root, 'vendor/jolt.wasm');

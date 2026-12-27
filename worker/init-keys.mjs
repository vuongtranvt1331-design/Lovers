// Create once per deployment. Keep the private half out of Pages and Git.
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const local = fileURLToPath(new URL('./.secrets/', import.meta.url));
mkdirSync(local, {recursive:true});
if (existsSync(local + 'vapid.json')) throw new Error('Already initialized. Keep using the existing keys.');
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const { x, y, d } = privateKey.export({format:'jwk'});
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(x,'base64url'), Buffer.from(y,'base64url')]).toString('base64url');
writeFileSync(local+'vapid.json', JSON.stringify({VAPID_PRIVATE_KEY:d}), {flag:'wx',mode:0o600});
writeFileSync(local+'public.txt', pub, {flag:'wx'});
console.log('VAPID pair generated locally. Use public.txt for the browser and provision vapid.json as a Worker secret.');

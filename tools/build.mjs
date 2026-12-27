// Run from the project root. All build tools stay off the player's device.
import {build} from 'esbuild';
import {minify} from 'terser';
import {zipSync} from 'fflate';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync} from 'node:fs';
import {basename} from 'node:path';
import {formatVersion, formatVersionLabel, parseVersion} from './version.mjs';

const read = path => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
const pkg = JSON.parse(read('package.json'));
const appVersion = formatVersion(parseVersion(pkg.version || '0.0.0'));
const displayVersion = formatVersionLabel(appVersion, pkg.versionTime || null);
const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 12);
const quote = JSON.stringify;
const check = process.argv.includes('--check');
const options = {bundle:true, minify:true, legalComments:'none', charset:'utf8', write:false,
  format:'esm', target:['es2022','safari15.4']};
// Fetch the small room client and the 3D engine concurrently. Both stay
// compressed on disk and share a single release with the offline worker.
async function bundleModule(name, entry) {
  const game = await build({...options, entryPoints:[entry]});
  const {code} = await minify(game.outputFiles[0].text, {module:true, compress: {passes: 2}});
  const binary = gzipSync(code, {level:9});
  const path = 'app/' + name + '-' + hash(binary) + '.bin';
  const integrity = 'sha384-' + createHash('sha384').update(binary).digest('base64');
  return {path,binary,integrity};
}
const [core,scene] = await Promise.all([
  bundleModule('core','game/main.js'), bundleModule('scene','game/world.js')
]);
const integrity = {[core.path]:core.integrity,[scene.path]:scene.integrity};
const {outputFiles:[loader]} = await build({...options, entryPoints:['tools/loader.js'],
  define:{CORE:quote(basename(core.path)), CORE_INTEGRITY:quote(core.integrity),
    SCENE:quote(basename(scene.path)), SCENE_INTEGRITY:quote(scene.integrity)}});
const start = 'app/start-' + hash(loader.contents) + '.js';

const sheets = ['game','notebook','chat','activities','forecast','miniature','furniture','notificationSettings','theme','dusk'].map(name => read('game/' + name + '.css'));
const {outputFiles:[css]} = await build({minify:true, write:false, charset:'utf8',
  target:options.target, stdin:{loader:'css',contents:sheets.join('\n')}});
const styles = 'app/style-' + hash(css.contents) + '.css';
const bundle = {[core.path]:core.binary, [scene.path]:scene.binary, [start]:loader.contents, [styles]:css.contents};

const common = ['manifest.webmanifest', 'game/nunito.woff2', 'assets/cofi-frame.webp', 'assets/icons/icon.svg', 'assets/icons/cofi-wordmark.webp',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/apple-touch-icon.png', 'assets/icons/moods.webp'];
const html = read('index.html')
  .replace(/name="pocket-version" content="[^"]+"/, 'name="pocket-version" content="' + displayVersion + '"')
  .replace(/name="pocket-release" content="[^"]+"/,'name="pocket-release" content="@VERSION@"')
  .replace(/href="\.\/app\/style[^"]*\.css"/, 'href="./' + styles + '"')
  .replace(/src="\.\/app\/start[^"]*\.js"/, 'src="./' + start + '"');
const worker = read('sw.js')
  .replace(/^const VERSION = .*;$/m, "const VERSION = '@VERSION@';")
  .replace(/^const BUNDLE = .*;$/m, 'const BUNDLE = ' + quote(Object.keys(bundle)) + ';')
  .replace(/^const BUNDLE_INTEGRITY = .*;$/m, 'const BUNDLE_INTEGRITY = ' + quote(integrity) + ';');
if (![html,worker].every(t => t.includes('@VERSION@')) || !html.includes(displayVersion) || !html.includes(start) || !html.includes(styles)
  || !worker.includes(quote(integrity))) throw Error('Missing release references');
const files = Object.fromEntries(common.map(path => [path,readFileSync(path)]));
// Include optional models in the release identity and ZIP, never in the
// service worker's install list or in the main scene binary.
for (const name of readdirSync('assets/furniture').sort()) {
  if (!/^[a-z]+-[12]\.js$/.test(name)) continue;
  const path = 'assets/furniture/' + name;
  files[path] = Buffer.from(read(path));
}
const version = appVersion + '-' + hash(Buffer.concat([Buffer.from(html + worker), ...Object.values(files)]));
Object.assign(files, bundle, {
  'index.html': Buffer.from(html.replace('@VERSION@',version)),
  'sw.js': Buffer.from(worker.replace('@VERSION@',version))
});
const bytes = Object.values(files).reduce((size, file) => size + file.length, 0);
console.log(version, Object.keys(files).length, 'runtime files,', bytes, 'bytes');
if (bytes > 735736) throw Error('Runtime exceeds half the v9 payload');
if (!check) mkdirSync('app', {recursive:true});
for (const path of [...Object.keys(bundle),'index.html','sw.js']) {
  const same = existsSync(path) && readFileSync(path).equals(files[path]);
  if (check && !same) throw Error('Rebuild required: ' + path);
  if (!same) writeFileSync(path, files[path]);
}
// Prune only previously generated files; leave unrelated files untouched.
for (const name of readdirSync('app')) {
  const path = 'app/' + name;
  if (!/^((?:core|scene|start|style)-[0-9a-f]{12})\.(bin|js|css)$/.test(name) || files[path]) continue;
  if (check) throw Error('Old output: ' + name);
  unlinkSync(path);
}
if (process.argv.includes('--zip')) {
  // Keep the offline launcher and all distribution notices in the runnable ZIP.
  for (const name of ['Mo-Pocket-Space.bat','game/THREE-LICENSE.txt','game/NUNITO-OFL.txt','tools/FFLATE-LICENSE.txt'])
    files[name] = readFileSync(name);
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([path,bytes])=>
    ['Pocket-Space/'+path,[bytes,{level:/\.(bin|woff2|png)$/.test(path)?0:9}]])));
  writeFileSync('Pocket-Space-3D.zip',zip);
  console.log('Pocket-Space-3D.zip',zip.length,'bytes');
}

// Start both downloads now. The room can begin syncing while Three.js is
// still in flight, without a second document or a second loading screen.
import { gunzipSync } from 'fflate';

async function loadModule(file, integrity) {
  const response = await fetch(new URL(file, import.meta.url), {integrity});
  if (!response.ok) throw new Error('Game download failed: ' + response.status);
  // GitHub Pages serves .bin as binary. On hosts that already decoded the
  // response, leave those bytes untouched. Older WebKit can use the JS decoder.
  const bytes = new Uint8Array(await response.arrayBuffer());
  let source = bytes;
  if (bytes[0] === 31 && bytes[1] === 139) {
    if (typeof DecompressionStream === 'function' && Blob.prototype.stream) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      source = await new Response(stream).blob();
    } else {
      source = gunzipSync(bytes);
    }
  }
  const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
  try {
    return await import(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

let failed = false;
const scene = loadModule(SCENE, SCENE_INTEGRITY);
const game = loadModule(CORE, CORE_INTEGRITY).then(core => {
  if (!failed) return core.boot(scene);
});
Promise.all([scene,game]).catch(error => {
  failed = true;
  console.error(error);
  const loading = document.getElementById('loading');
  const retry = loading.querySelector('button');
  loading.querySelector('span').textContent = error.name === 'WebGLError'
    ? 'Chưa mở được cảnh 3D. Hãy bật WebGL rồi thử lại.'
    : 'Chưa tải được trò chơi. Hãy kiểm tra kết nối.';
  retry.hidden = false;
  retry.disabled = false;
  retry.onclick = () => location.reload();
});

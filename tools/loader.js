// Build-time constants name the immutable, integrity-checked game module.
import { gunzipSync } from 'fflate';

async function start() {
  const response = await fetch(new URL(SCENE, import.meta.url), {integrity: INTEGRITY});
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
    await import(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

start().catch(error => {
  console.error(error);
  document.getElementById('loading').innerHTML =
    '<strong>Chưa tải được Pocket Space</strong><span>Kiểm tra kết nối rồi thử lại nhé.</span><a href="">Tải lại</a>';
});

import { mountOverpacked } from '../minigames/overpacked/sdk/overpacked-embed.mjs';
import { icon } from './icons.js';

export function createOverpackedHost({ onOpen, onClose, notify }) {
  let overlay = null;
  let mountNode = null;
  let instance = null;

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'overpackedOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Overpacked');
    overlay.hidden = true;

    mountNode = document.createElement('div');
    mountNode.id = 'overpackedMount';

    const closeBtn = document.createElement('button');
    closeBtn.id = 'overpackedClose';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Thoát về Pocket Space');
    closeBtn.title = 'Thoát về Pocket Space';
    closeBtn.innerHTML = icon('x');
    closeBtn.onclick = () => close();

    overlay.append(mountNode, closeBtn);
    document.body.append(overlay);
  }

  function close() {
    if (!instance && (!overlay || overlay.hidden)) return;
    const current = instance;
    instance = null;
    try { current?.destroy(); } catch {}
    if (mountNode) mountNode.replaceChildren();
    if (overlay) overlay.hidden = true;
    onClose?.();
  }

  function open(mode, { profile = 'ppa', sound = true } = {}) {
    ensureOverlay();
    if (instance) {
      try { instance.destroy(); } catch {}
      instance = null;
    }
    mountNode.replaceChildren();
    overlay.hidden = false;
    onOpen?.();

    const wantCoop = mode === 'coop';
    instance = mountOverpacked(mountNode, {
      entryUrl: './minigames/overpacked/index.html',
      embed: true,
      skipIntro: true,
      skin: profile === 'tbv' ? 'tbv' : 'ppa',
      sound: Boolean(sound),
      onReady() {
        if (!instance) return;
        if (wantCoop) instance.openCoop();
        else instance.startSolo();
      },
      onLevelComplete(ev) {
        if (ev?.houseId) {
          const stars = ev.stars ? ' · ' + ev.stars + ' sao' : '';
          notify?.('Hoàn thành Nhà ' + ev.houseId + stars + '!');
        }
      },
      onExit() {
        close();
      }
    });
  }

  return {
    open,
    close,
    isOpen: () => Boolean(overlay && !overlay.hidden),
  };
}

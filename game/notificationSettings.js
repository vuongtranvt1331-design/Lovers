import { icon } from './icons.js';
import { weatherIcon } from './weatherIcons.js';
import { commuteControls } from './commuteSettings.js';

const hours = ['Buổi sáng', 'Buổi trưa', 'Buổi chiều', 'Buổi tối'];
const sky = ['sunrise', 'rays', 'sunset', 'moon'];
const topics = [
  ['stale', 'Quên đổi hoạt động'],
  ['messages', 'Tin nhắn mới'],
  ['water', 'Cây còn thiếu nước', '21:00'],
  ['notes', 'Ghi chú chưa hoàn thành', '22:00']
];
const bell = `<svg aria-hidden="true" viewBox="0 0 36 36" stroke="#243d59" stroke-width="1.9" stroke-linejoin="round">
  <circle cx="18" cy="29" r="4" fill="#fa9166"/><circle cx="18" cy="6" r="3" fill="#ffbc55"/>
  <path fill="#ffc54d" d="M4 26q4-4 4-11a10 10 0 0 1 20 0q0 7 4 11v2H4Z"/>
  <path d="M12 15q0-4 4-6" fill="none" stroke="#fff8cf" stroke-width="3" stroke-linecap="round"/>
  <path d="M4 24h27" stroke="#d67936"/>
</svg>`;

const toggle = (key, label) => `<label class="push-switch">
  <input type="checkbox" name="${key}" role="switch" aria-label="${label}"><i></i>
</label>`;
const time = (key, label) => `<input type="time" lang="vi" name="${key}" step="60" aria-label="${label}">`;

function advice(state) {
  if (state.isIosBrowser)
    return 'Trong Safari, chọn Chia sẻ → Thêm vào Màn hình chính. Nếu đã cài, hãy mở Pocket Space từ biểu tượng đó.';
  if (!state.supported)
    return 'Hãy mở bản HTTPS của Pocket Space trên trình duyệt hỗ trợ thông báo. Trên iPhone cần iOS 16.4 trở lên.';
  if (state.permission === 'denied')
    return 'Bạn đã chặn thông báo. Hãy cho phép Pocket Space gửi thông báo trong cài đặt của thiết bị hoặc trình duyệt.';
  if (!state.configured) return 'Đang chờ kết nối Cloudflare. Chưa thể đăng ký hoặc gửi thử.';
  return '';
}

// This panel shares the game dialog. Keep form edits local until a successful
// enable/save and never repaint the next menu after a delayed response.
export function showNotificationSettings({ modal, choices, showMenu, pause, client }) {
  showMenu('Thông báo', 'notifications');
  const back = document.createElement('button');
  back.className = 'return-pause';
  back.setAttribute('aria-label', 'Về Menu');
  back.textContent = '‹';
  back.onclick = pause;
  modal.querySelector('header').prepend(back);

  const form = document.createElement('form');
  form.className = 'push-settings';
  form.noValidate = true;
  form.innerHTML = `
    <section class="push-device">
      <div class="push-line">${bell}<strong id="pushState"></strong>
        <button type="button" id="pushToggle"></button>
      </div>
      <div class="push-line push-owner" role="radiogroup" aria-label="Hồ sơ nhận thông báo">
        <span>Nhận tin cho</span>
        ${['ppa', 'tbv'].map(id => `<label><input type="radio" name="profile" value="${id}">
          <span>${icon('check')}${id.toUpperCase()}</span></label>`).join('')}
      </div>
      <small id="pushHelp"></small>
      <div class="push-tests">
        <button id="pushNow" type="button">Tạo thông báo ngay</button>
        <button id="pushLater" type="button">Thử sau 1 phút</button>
      </div>
      <small id="pushReceipt" hidden></small>
    </section>
    <section>
      <h3>Nhắc đổi hoạt động <small>Giờ Hà Nội</small></h3>
      ${hours.map((label, i) => `<div class="push-line">${weatherIcon(sky[i])}
        <span>${label}</span>${time('at'+i, 'Giờ nhắc '+label.toLowerCase())}
        ${toggle('on'+i, 'Nhắc '+label.toLowerCase())}</div>`).join('')}
      <small>Bỏ qua nếu bạn vừa đổi hoạt động trong 15 phút qua.</small>
      <div class="push-line push-quiet">${weatherIcon('moon')}<strong>Giờ yên lặng</strong>${toggle('quiet', 'Giờ yên lặng')}</div>
      <div class="push-period">Từ ${time('start', 'Yên lặng từ')} đến ${time('end', 'Yên lặng đến')}</div>
    </section>
    <section>
      <h3>Nhắc thông minh</h3>
      <div class="push-line">${weatherIcon('weather')}<span>Thời tiết trước giờ đi làm</span>
        ${toggle('commute', 'Thời tiết trước giờ đi làm')}</div>
      <small id="commuteHelp">Nhắc trước 1 giờ về trang phục, mưa, UV và bụi mịn.</small>
      <div class="commute-details" hidden></div>
      ${topics.map(([key, label, at]) => `<div class="push-line"><span>${label}</span>` +
        (at ? `<small>${at}</small>` : '') + toggle(key, label) + '</div>' +
        (key !== 'messages' ? '' : `<div class="push-preview">
          <div class="push-line"><span>Xem trước nội dung</span>${toggle('preview', 'Xem trước nội dung')}</div>
          <small><b></b><span></span></small>
        </div>`)).join('')}
    </section>
    <footer>
      <span role="status" aria-live="polite" aria-atomic="true"></span>
      <button id="pushSave" type="submit" hidden>Lưu thay đổi</button>
    </footer>`;
  choices.append(form);
  const field = key => form.elements.namedItem(key);
  const status = form.querySelector('[role=status]');
  let pending = false, dirty = false;
  const commute = commuteControls(form, field, time, () => { dirty = true; render(); });

  function fill(s) {
    field('profile').value = s.profile;
    commute.fill(s.commute);
    s.reminders.forEach(({ time, enabled }, i) => {
      field('at'+i).value = time;
      field('on'+i).checked = enabled;
    });
    for (const [key] of topics) field(key).checked = s[key];
    field('preview').checked = !!s.preview;
    field('quiet').checked = s.quiet.enabled;
    field('start').value = s.quiet.start;
    field('end').value = s.quiet.end;
    dirty = false;
  }

  function read() {
    const saved = client.state().settings;
    const used = new Set();
    const reminders = hours.map((label, i) => {
      const enabled = field('on'+i).checked;
      const time = field('at'+i).value;
      if (enabled && !time) throw new Error('Chọn giờ nhắc cho '+label.toLowerCase()+'.');
      if (enabled && used.has(time)) throw new Error('Các giờ nhắc đang bật cần khác nhau.');
      if (enabled) used.add(time);
      return { time: time || saved.reminders[i].time, enabled };
    });
    const enabled = field('quiet').checked;
    const start = field('start').value, end = field('end').value;
    if (enabled && (!start || !end || start === end))
      throw new Error('Chọn hai mốc giờ khác nhau để bắt đầu và kết thúc giờ yên lặng.');
    return {
      profile: field('profile').value, reminders, preview: field('messages').checked && field('preview').checked,
      commute: commute.read(saved.commute),
      ...Object.fromEntries(topics.map(([key]) => [key, field(key).checked])),
      quiet: { enabled, start: start || saved.quiet.start, end: end || saved.quiet.end }
    };
  }

  function render(message = '', failed = false) {
    const s = client.state();
    const help = advice(s);
    const busy = pending || s.busy;
    const blocked = busy || Boolean(help);
    form.dataset.enabled = String(s.enabled);
    form.setAttribute('aria-busy', String(busy));
    form.querySelector('#pushState').textContent = s.enabled ? 'Đang bật' : 'Đang tắt';
    form.querySelector('#pushHelp').textContent = help || (s.enabled
      ? 'Cài đặt riêng cho máy này. Bạn có thể gửi thử cả trong giờ yên lặng.'
      : 'Chỉ cần cấp quyền trên máy này, không cần tạo tài khoản.');
    field('pushToggle').textContent = s.enabled ? 'Tắt thông báo' : 'Bật thông báo';
    field('pushToggle').disabled = s.enabled ? busy : blocked;
    field('pushNow').disabled = field('pushLater').disabled = blocked || !s.enabled;
    const receipt = form.querySelector('#pushReceipt');
    receipt.hidden = !s.receipt;
    if (s.receipt) {
      const {at, provider, status, delayed} = s.receipt;
      const when = new Date(at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});
      receipt.textContent = (delayed ? 'Hẹn giờ' : 'Gửi ngay') + ' · ' + when + ' · Cloudflare → ' + provider
        + (status ? ' · HTTP ' + status : ' · Chưa nhận được phản hồi');
    }
    for (const input of form.querySelectorAll('input')) input.disabled = blocked;
    commute.render(blocked);
    const preview = form.querySelector('.push-preview:not(#shiftExample)');
    preview.hidden = !field('messages').checked;
    preview.querySelector('b').textContent = (field('profile').value === 'ppa' ? 'TBV' : 'PPA') + ' vừa nhắn cho bạn';
    preview.querySelector('small span').textContent = field('preview').checked
      ? 'Chiều nay mình ăn gì nhỉ?' : 'Chạm để mở cuộc trò chuyện.';
    hours.forEach((_, i) => { field('at'+i).disabled = blocked || !field('on'+i).checked; });
    field('start').disabled = field('end').disabled = blocked || !field('quiet').checked;
    field('pushSave').hidden = !dirty || !!help;
    field('pushSave').disabled = blocked;
    field('pushSave').textContent = s.enabled ? 'Lưu thay đổi' : 'Bật và lưu';
    status.textContent = message || (dirty && !help ? 'Chưa lưu' : '');
    status.dataset.error = String(failed);
    status.parentElement.hidden = !status.textContent && field('pushSave').hidden;
  }

  async function run(operation, wait, done, write = false) {
    if (pending) return;
    pending = true;
    let message, failed = false;
    try {
      // On iOS, subscription must start inside the original click gesture.
      const result = operation();
      render(wait);
      await result;
      if (write) fill(client.state().settings);
      message = done;
    } catch (error) {
      message = client.state().error || error?.message || 'Chưa thực hiện được. Hãy thử lại.';
      failed = true;
    } finally {
      pending = false;
      if (form.isConnected) render(message, failed);
    }
  }

  function save() {
    const active = client.state().enabled;
    return run(() => active ? client.save(read()) : client.enable(read()),
      'Đang lưu…', active ? 'Đã lưu trên máy này.' : 'Đã bật thông báo trên máy này.', true);
  }
  form.oninput = form.onchange = () => { dirty = true; render(); };
  form.onsubmit = event => { event.preventDefault(); save(); };
  field('pushToggle').onclick = () => client.state().enabled
    ? run(() => client.disable(), 'Đang tắt…', 'Đã tắt thông báo trên máy này.', true)
    : save();
  field('pushNow').onclick = () => run(() => client.test(), 'Cloudflare đang gửi…',
    'Dịch vụ đẩy đã nhận yêu cầu từ Cloudflare. Hãy kiểm tra thông báo trên máy này.');
  field('pushLater').onclick = () => run(() => client.test(60), 'Đang hẹn giờ…',
    'Đã hẹn gửi. Bạn có thể khóa màn hình và kiểm tra sau 1–2 phút.');
  fill(client.state().settings);
  render();
  if (!advice(client.state()))
    void run(() => client.check(), 'Đang kiểm tra…', '', true);
}

import { commuteMessage } from '../js/commuteMessage.js';
import { defaultShift, maxShifts, reminderTime, validShifts } from '../js/commuteSchedule.js';

export function commuteControls(form, field, timeInput, changed) {
  const panel = form.querySelector('.commute-details');
  panel.innerHTML = `
    ${Array.from({length:maxShifts}, (_,i) => `<div class="push-line shift" hidden>
      <span>Đi làm${timeInput('shift'+i, 'Giờ đi làm thứ '+(i+1))}</span>
      <small></small>
      ${i ? '<button type="button" data-remove="'+i+'" aria-label="Xóa giờ đi làm thứ '+(i+1)+'">×</button>' : ''}
    </div>`).join('')}
    <button type="button" id="addShift">＋ Thêm giờ đi làm</button>
    <small id="shiftNote" aria-live="polite"></small>
    <div class="push-preview" id="shiftExample"><small><b></b><span></span></small></div>`;
  const rows = [...panel.querySelectorAll('.shift')];
  const example = panel.querySelector('#shiftExample');
  const departures = () => rows.filter(row => !row.hidden).map(row => row.querySelector('input').value);
  function setShifts(times) {
    rows.forEach((row, i) => {
      row.hidden = i >= times.length;
      field('shift'+i).value = times[i] || '';
    });
  }
  field('addShift').onclick = () => {
    const times = departures();
    const next = ['08:00','18:00',defaultShift].find(time => !times.includes(time));
    setShifts([...times, next]);
    changed();
    field('shift'+times.length).focus();
  };
  for (const b of panel.querySelectorAll('[data-remove]')) b.onclick = () => {
    setShifts(departures().filter((_,i) => i !== Number(b.dataset.remove)));
    changed();
  };

  function render(blocked) {
    panel.hidden = !field('commute').checked;
    if (panel.hidden) return;
    const times = departures();
    const start = field('start').value, end = field('end').value;
    const alerts = new Set();
    times.forEach((time, i) => {
      const at = reminderTime(time);
      const quiet = at && field('quiet').checked && start && end &&
        (start < end ? at >= start && at < end : at >= start || at < end);
      rows[i].querySelector('small').textContent = at ? 'Nhắc ' + at : 'Chọn giờ';
      if (quiet) alerts.add(at + ' nằm trong giờ yên lặng nên sẽ bỏ qua.');
      else if (at && [0,1,2,3].some(j => field('on'+j).checked && field('at'+j).value === at))
        alerts.add('Ưu tiên thời tiết nếu trùng giờ nhắc đổi hoạt động.');
    });
    panel.querySelector('#shiftNote').textContent = [...alerts].join(' ');
    field('addShift').hidden = times.length >= maxShifts;
    for (const b of panel.querySelectorAll('button')) b.disabled = blocked;
    example.hidden = !times[0];
    if (times[0]) {
      const [hour, minute] = times[0].split(':');
      const time = Number(hour) + 'h' + (minute === '00' ? '' : minute);
      const sample = commuteMessage(field('profile').value, {time, temp:19, wind:18, pm25:62});
      example.querySelector('b').textContent = 'Ví dụ · ' + sample.title;
      example.querySelector('span').textContent = sample.body;
    }
  }
  return {
    render,
    fill(saved) {
      field('commute').checked = !!saved?.enabled;
      setShifts(validShifts(saved?.times) ? saved.times : [defaultShift]);
    },
    read(saved) {
      const times = departures();
      const enabled = field('commute').checked;
      if (enabled && !validShifts(times)) throw new Error('Chọn giờ đi làm cho mỗi ca, không trùng nhau.');
      return {enabled, times:validShifts(times) ? times : saved?.times || [defaultShift]};
    }
  };
}

import { weatherIcon as art } from './weatherIcons.js';
import { snowing, scorching, weatherColor } from './weather.js';
import { icon } from './icons.js';

// A small lakeside illustration. Its palette follows the Hanoi day/night cycle.
const lakeside = `<svg class="lake" viewBox="0 0 172 112" aria-hidden="true">
  <g fill="#fff" opacity=".68">
    <path d="M92 33c0-6 6-9 11-8 4-14 24-13 27 1 8-2 14 2 14 7Z"/>
    <path d="M16 55q0-6 8-6c1-9 14-13 18-2q9-2 12 8Z"/>
  </g>
  <path d="M20 95Q90 43 172 72V112H0Z" fill="#68b4a3"/>
  <g stroke="#2c5c5a" stroke-width="1.65" stroke-linejoin="round">
    <path fill="#5eaf73" d="M0 94Q0 87 13 88T30 80q1-12 12-8 8-15 21-1 8-6 14 2L132 89q-7-26 11-29 12-9 15-2 5-16 14-12v54Z"/>
    <path fill="#a1cf62" d="M10 99q0-10 18-8 5-13 14-8 2-8 14-3t16 4L109 98q1-12 15-13 1-18 16-9 14-16 21-3l11-6v36H10Z"/>
  </g>
  <path d="M0 99Q63 89 172 88V112H0" fill="#66c8da"/>
  <ellipse cx="97" cy="94" rx="51" ry="5" fill="#438f9b"/>
  <g stroke="#314659" stroke-width="2" stroke-linejoin="round">
    <path d="M60 74h67v18H60zM67 55h53v17H67zM79 39h29v15H79z" fill="#ffe1a0"/>
    <path fill="#e87e50" d="M53 68q13 5 18-3h44q5 8 18 3l-5 8H59Zm9-18q9 5 18-4h27q9 9 18 4l-5 7H67Zm10-16q13 2 21-12 8 14 22 12l-6 6H77Z"/>
    <path fill="#567085" d="M69 91v-6a4 4 0 0 1 8 0v6Zm20 0v-6a4 4 0 0 1 8 0v6Zm20 0v-6a4 4 0 0 1 8 0v6ZM77 65v-4m16 4v-4m16 4v-4"/>
    <path fill="#ffcd76" d="M58 91h71v3H58Z"/>
  </g>
  <path stroke="#fff9ce" stroke-linecap="round" stroke-width="2.2" d="M31 101h24m29 1h25m21-4h13m-82 10h12m34-2h22"/>
</svg>`;
const temp = n => Number.isFinite(n) ? Math.round(n) + '°' : '—';
const value = (n, unit) => Number.isFinite(n) ? String(Math.round(n * 10) / 10).replace('.', ',') + unit : '—';
const dateLabel = date => date.slice(8, 10) + '/' + date.slice(5, 7);
const rain = n => `<span class="wx-rain">${art('drop')}${value(n, '%')}</span>`;
const weekday = date => ['CN','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][new Date(date + 'T00:00:00Z').getUTCDay()];
const timeLabel = s => /^\d\d:\d\d$/.test(s) ? s : '—';
function overview(w, effects) {
  const cached = w.updated ? `${w.stale ? 'Bản lưu' : 'Cập nhật'} ${timeLabel(w.updated.slice(11))} · ${dateLabel(w.updated)}` : 'Chưa có bản tin mới';
  const scene = effects && snowing(w) ? 'Tuyết trong game' : effects && scorching(w) ? 'Hơi nóng trong game' : '';
  return `<div class="wx-view ${w.night ? 'at-night' : ''}">
    ${lakeside}
    <div class="wx-now">${art(w.symbol)}<div><strong data-weather-color="${weatherColor('temperature', w.temp)}">${temp(w.temp)}${w.temp == null ? '' : 'C'}</strong><b>${w.name}</b></div></div>
    <small>${cached}</small>
    </div>
    <div class="wx-metrics">
      <div>${art('drop')}<span>Mưa ${value(w.minutes,' phút')}<b>${value(w.mm, ' mm')}</b></span></div>
      <div><span>Mưa giờ này<b>${value(w.probability, '%')}</b></span></div>
      <div>${art('wind')}<span>Gió<b>${value(w.wind, ' km/h')}</b></span></div>
      <div><span>UV<b data-weather-color="${weatherColor('uv', w.uv)}">${value(w.uv, '')}</b></span></div>
      <div><span>Bụi mịn PM2.5${w.airStamp ? ' · ' + timeLabel(w.airStamp) : ''}<b data-weather-color="${weatherColor('pm25', w.pm25)}">${value(w.pm25, ' µg/m³')}</b></span></div>
    </div>
    ${scene ? `<small class="wx-effect">${scene}</small>` : ''}`;
}

export function renderForecast(container, w, effects) {
  const dialog = container.closest('dialog');
  const previous = container.querySelector('.wx-hours');
  const offset = previous?.scrollLeft;
  const top = dialog.scrollTop;
  const today = w.local.slice(0, 10);
  const days = w.days;
  const title = d => d.date === today ? 'Hôm nay' : weekday(d.date);
  const selected = days.find(d => d.date === previous?.dataset.date) ?? days[0];
  const low = Math.min(...days.map(d => d.low));
  const high = Math.max(...days.map(d => d.high));
  function dayRow(d) {
    const range = Math.max(1, high - low);
    const label = `${title(d)} ${dateLabel(d.date)}, ${d.name}, ${temp(d.low)} đến ${temp(d.high)}, khả năng mưa ${value(d.probability, '%')}`;
    return `<button class="wx-day" data-date="${d.date}" aria-label="${label}" title="${label}">
      <span>${title(d)}<small>${dateLabel(d.date)}</small></span>
      ${art(d.symbol)}${rain(d.probability)}
      <span class="wx-low">${temp(d.low)}</span>
      <span class="wx-band"><i style="left:${100*(d.low-low)/range}%;right:${100*(high-d.high)/range}%"></i></span>
      <strong>${temp(d.high)}</strong></button>`;
  }
  container.innerHTML = `<section class="wx-today">${overview(w, effects)}
    <div class="wx-timeline">
      <div class="wx-title">${art('clock')}<h3 id="hourTitle"></h3>
        <button class="wx-prev" aria-label="Xem giờ trước">${icon('arrow')}</button>
        <button class="wx-next" aria-label="Xem giờ sau">${icon('arrow')}</button>
      </div>
      <div class="wx-hours" tabindex="0" role="list" aria-labelledby="hourTitle"></div>
      <div class="wx-sun"></div>
    </div>
    </section>
    <section class="wx-week">
      <div class="wx-title">${art('calendar')}<h3>Dự báo ${days.length || 7} ngày</h3></div>
      <div class="wx-days">${days.map(dayRow).join('') || '<p>Chưa có dự báo. Game sẽ tải lại khi có mạng.</p>'}</div>
    </section>
    <div class="wx-credit">Giờ Hà Nội · <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo ↗</a><br>
      PM2.5 ước tính từ mô hình <a href="https://ads.atmosphere.copernicus.eu/datasets/cams-global-atmospheric-composition-forecasts" target="_blank" rel="noopener noreferrer">CAMS Global ↗</a>
      · <a href="https://open-meteo.com/en/docs/air-quality-api#data_sources" target="_blank" rel="noopener noreferrer">CAMS ENSEMBLE ↗</a>
    </div>`;
  const timeline = container.querySelector('.wx-timeline');
  timeline.hidden = !selected;
  if (!selected) return;
  const hours = container.querySelector('.wx-hours');
  const prev = container.querySelector('.wx-prev');
  const next = container.querySelector('.wx-next');
  const buttons = [...container.querySelectorAll('.wx-day')];
  function updateArrows() {
    prev.disabled = hours.scrollLeft < 2;
    next.disabled = hours.scrollLeft + hours.clientWidth >= hours.scrollWidth - 2;
  }
  function select(day, initial = false) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.date === day.date));
    hours.dataset.date = day.date;
    container.querySelector('#hourTitle').textContent = title(day) + ' · ' + dateLabel(day.date);
    const activeTime = day.date === today ? w.local.slice(11,13) + ':00' : '';
    hours.innerHTML = day.hours.map(h => {
      const label = `${h.time} · ${h.name} · ${temp(h.temp)} · Khả năng mưa ${value(h.probability,'%')}`;
      return `<div role="listitem" class="wx-hour" title="${label}" aria-label="${label}" aria-current="${h.time === activeTime ? 'time' : 'false'}">
        <span>${h.time.slice(0,2)}h</span>${art(h.symbol)}<b>${temp(h.temp)}</b>${rain(h.probability)}
      </div>`;
    }).join('') || '<p>Chưa có dữ liệu theo giờ.</p>';
    const current = hours.querySelector('[aria-current=time]');
    hours.scrollLeft = initial && previous?.dataset.date === day.date ? offset : current?.offsetLeft ?? 0;
    container.querySelector('.wx-sun').innerHTML = `<span>${art('sunrise')}Bình minh ${timeLabel(day.sunrise)}</span>
      <span>${art('sunset')}Hoàng hôn ${timeLabel(day.sunset)}</span>`;
    updateArrows();
    if (!initial && timeline.getBoundingClientRect().top < dialog.querySelector('header').getBoundingClientRect().bottom) {
      dialog.scrollTop += timeline.getBoundingClientRect().top - dialog.querySelector('header').getBoundingClientRect().bottom;
    }
  }
  buttons.forEach((button, i) => button.onclick = () => select(days[i]));
  prev.onclick = () => { hours.scrollLeft -= hours.clientWidth * .8; };
  next.onclick = () => { hours.scrollLeft += hours.clientWidth * .8; };
  hours.onscroll = updateArrows;
  select(selected, true);
  dialog.scrollTop = top;
}

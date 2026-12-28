// Shared by the notification settings preview and the scheduled Worker.
export function commuteMessage(profile, forecast) {
  if (!['ppa', 'tbv'].includes(profile) || !Number.isFinite(forecast?.temp) || !forecast.time) return null;
  const { time, temp, code, rainChance, wind, uv, pm25, eveningTemp } = forecast;
  const feelsLike = forecast.feelsLike ?? temp;
  const storm = [95, 96, 99].includes(code);
  const rain = storm || rainChance >= 50 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const breezy = wind >= 15;
  const condition = storm ? ', có thể có dông' : rain ? ', có thể mưa' : breezy ? ', có gió' : '';
  const body = [time + ' khoảng ' + Math.round(temp) + '°C' + condition + '.'];
  const outfit = feelsLike < 16 ? 'áo ấm' : feelsLike < 22 ? (breezy ? 'áo khoác gió' : 'áo khoác mỏng')
    : uv >= 3 ? 'áo dài tay thoáng' : feelsLike >= 30 ? 'đồ thoáng mát' : 'áo mỏng';
  body.push('Mặc ' + outfit + (rain ? ', nhớ mang áo mưa.' : ' nhé.'));
  if (uv >= 6) body.push('UV ' + Math.round(uv) + ', nhớ che nắng.');
  if (Number.isFinite(pm25) && Math.round(pm25) > 50) body.push('Bụi mịn cao, cân nhắc đeo N95 vừa khít.');
  if (feelsLike >= 22 && Number.isFinite(eveningTemp) && eveningTemp < 21 && temp - eveningTemp >= 3) {
    body.push('Tối còn ' + Math.round(eveningTemp) + '°C, mang thêm áo khoác.');
  }
  return { title:profile === 'ppa' ? 'TBV nhắc bạn 💙' : 'PPA nhắc bạn 🩷', body:body.join(' ') };
}

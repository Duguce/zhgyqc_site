// The calendar follows fixed China Standard Time, even on a device abroad.
// Use arithmetic day numbers to avoid historical Shanghai DST in Intl/Date.
import { termAt } from './terms.mjs';
import { lunarYears } from './lunar-years.mjs';

export { termAt, termIds, yearTerms } from './terms.mjs';

const DAY = 86400000, BEIJING = 8 * 3600000;
const MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
const DIGITS = '一二三四五六七八九十';

function newYear(year) {
  return Date.UTC(year, 0, 1) / DAY + lunarYears[year - 1900][0];
}

function lunarDate(day, year) {
  if (day < newYear(year)) year--;
  const [, leap, longMonths] = lunarYears[year - 1900];
  let remaining = day - newYear(year), i = 0;
  while (remaining >= 29 + ((longMonths >> i) & 1)) {
    remaining -= 29 + ((longMonths >> i) & 1);
    i++;
  }
  const month = MONTHS[leap && i >= leap ? i - 1 : i];
  const label = remaining === 19 ? '二十' : remaining === 29 ? '三十'
    : '初十廿'[Math.floor(remaining / 10)] + DIGITS[remaining % 10];
  const stem = '甲乙丙丁戊己庚辛壬癸'[(year - 4) % 10];
  const branch = '子丑寅卯辰巳午未申酉戌亥'[(year - 4) % 12];
  return stem + branch + '年' + (leap && i === leap ? '闰' : '') + month + '月' + label;
}

const RAD = Math.PI / 180;
const sin = deg => Math.sin(deg * RAD);
const cos = deg => Math.cos(deg * RAD);
const daysJ2000 = ms => ms / DAY - 10957.5;

// USNO solar coordinates, valid around J2000 ± 200 years.
// https://aa.usno.navy.mil/faq/sun_approx
function sun(d) {
  const mean = 280.459 + .98564736 * d;
  const anomaly = 357.529 + .98560028 * d;
  const longitude = mean + 1.915 * sin(anomaly) + .020 * sin(2 * anomaly);
  return { mean, anomaly, longitude };
}

// Beijing centre, level horizon. -50' includes refraction and the solar
// radius. Re-evaluate the coordinates at the estimated local event time.
// https://gml.noaa.gov/grad/solcalc/calcdetails.html
function horizon(day, sign) {
  const latitude = 39.9042, longitude = 116.4074;
  let instant = day * DAY - BEIJING + (sign < 0 ? 6 : 18) * 3600000;
  for (let iteration = 0; iteration < 2; iteration++) {
    const d = daysJ2000(instant);
    const { mean, longitude: lon } = sun(d);
    const tilt = 23.439 - .00000036 * d;
    const ra = Math.atan2(cos(tilt) * sin(lon), cos(lon)) / RAD;
    const dec = Math.asin(sin(tilt) * sin(lon)) / RAD;
    const equation = mean - ra - 360 * Math.round((mean - ra) / 360);
    const angle = Math.acos((sin(-50 / 60) - sin(latitude) * sin(dec)) / (cos(latitude) * cos(dec))) / RAD;
    instant = day * DAY + 240000 * (180 - longitude - equation + sign * angle);
  }
  return Math.round(instant / 60000) * 60000;
}

// Moon minus Sun ecliptic longitude. Leading periodic terms from Meeus,
// Astronomical Algorithms, ch. 47. This continuous fraction is for drawing
// and naming the Moon, never for determining civil dates of new moons.
function moon(ms) {
  const d = daysJ2000(ms), t = d / 36525;
  const { anomaly: s, longitude } = sun(d);
  const mean = 218.3164477 + 481267.88123421 * t - .0015786 * t * t;
  const elong = 297.8501921 + 445267.1114034 * t - .0018819 * t * t;
  const m = 134.9633964 + 477198.8675055 * t + .0087414 * t * t;
  const f = 93.272095 + 483202.0175233 * t - .0036539 * t * t;
  const lon = mean + 6.288774 * sin(m) + 1.274027 * sin(2 * elong - m)
    + .658314 * sin(2 * elong) + .213618 * sin(2 * m) - .185116 * sin(s)
    - .114332 * sin(2 * f) + .058793 * sin(2 * elong - 2 * m)
    + .057066 * sin(2 * elong - s - m) + .053322 * sin(2 * elong + m)
    + .045758 * sin(2 * elong - s) - .040923 * sin(s - m) - .03472 * sin(elong)
    - .030383 * sin(s + m) + .015327 * sin(2 * elong - 2 * f)
    - .012528 * sin(m + 2 * f) + .01098 * sin(m - 2 * f);
  const turns = (lon - longitude) / 360;
  const phase = turns - Math.floor(turns);
  const quarter = Math.round(phase * 4);
  // Keep the major phase labels for about one day around the event.
  const moonName = Math.abs(phase * 4 - quarter) < 1 / 15
    ? ['新月', '上弦月', '满月', '下弦月'][quarter % 4]
    : ['蛾眉月', '盈凸月', '亏凸月', '残月'][Math.floor(phase * 4)];
  return { phase, moonName };
}

export function calendarAt(ms) {
  if (!Number.isFinite(ms) || ms < Date.UTC(1901, 0, 1, -8) || ms >= Date.UTC(2101, 0, 1, -8)) return null;
  const term = termAt(ms);
  const day = Math.floor((ms + BEIJING) / DAY);
  const year = new Date(day * DAY).getUTCFullYear();
  // 五日为一候. The third lasts until the next solar term, not a fixed 15th day.
  const hou = Math.min(2, Math.floor((ms - term.start) / (5 * DAY)));
  return { ...term, hou, lunar: lunarDate(day, year), ...moon(ms),
    sunrise: horizon(day, -1), sunset: horizon(day, 1) };
}

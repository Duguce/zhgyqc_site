import { calendarAt, termAt, yearTerms } from './calendar.mjs';
import { terms } from './content.mjs';

const offset = 28800000;
export const minTime = Date.UTC(1901, 0, 1) - offset;
export const endTime = Date.UTC(2101, 0, 1) - offset;
export const dateOf = (ms) => new Date(ms + offset).toISOString().slice(0, 10);
export const clock = (ms) => new Date(ms + offset).toISOString().slice(11, 16);
export const monthDay = (ms) => dateOf(ms).slice(5).replace('-', '月') + '日';
const dayStart = (date) => Date.parse(date + 'T00:00:00+08:00');

// Civil date browsing includes the term that starts that day, even when
// the actual crossing is after noon. "Today" always follows the live clock.
export function previewTime(date) {
  const start = dayStart(date);
  if (!(start >= minTime && start < endTime) || dateOf(start) !== date) return null;
  return Math.max(start + 43200000, termAt(start + 86400000 - 1).start);
}

// The scroll starts with 立春; its January terms belong to the next civil year.
export function scrollTerms(view) {
  const year = Number(dateOf(view.start).slice(0, 4)) - (view.index >= 22 ? 1 : 0);
  return [...yearTerms(year).slice(2), ...yearTerms(year + 1).slice(0, 2)];
}

export function pageAt(ms, live, weather, dark) {
  const day = calendarAt(ms);
  if (!day) return null;
  const data = terms[day.index],
    { author, title } = data.poem;
  const now = live ? weather : null;
  const night = live && (ms < day.sunrise || ms >= day.sunset);
  const progress = (ms - day.sunrise) / (day.sunset - day.sunrise);
  const daylight = !live ? 0.5 : night ? 0.43 : Math.round(progress * 60) / 60;
  return {
    ...data,
    ...day,
    phases: data.hou,
    date: dateOf(ms),
    byline: (author === '佚名' ? '' : author) + '《' + title + '》',
    live,
    dark,
    night,
    daylight,
    sky: now?.sky,
    wind: now?.wind,
    intensity: now?.intensity,
    temperature: now?.temperature
  };
}

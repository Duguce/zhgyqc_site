import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarAt, termAt, termIds, yearTerms } from '../../assets/seasons/calendar.mjs';
import * as shared from '../../themes/qinglan/assets/js/weather/current-term.mjs';

const beijing = stamp => Date.parse(stamp + '+08:00');
const day = 86400000;

test('all crossings stay in order across 200 years, Jan 1 and the 360° longitude wrap', () => {
  assert.equal(new Set(termIds).size, 24);
  const start = beijing('1901-01-01T00:00');
  let previous = termAt(start);
  assert.equal(previous.id, 'dongzhi');
  for (let y = 1901; y <= 2100; y++) {
    const rows = yearTerms(y);
    assert.equal(rows.length, 24);
    assert.equal(rows[0].id, 'xiaohan');
    for (const row of rows) {
      assert.equal(row.start, previous.end);
      assert.equal(row.index, (previous.index + 1) % 24);
      assert.equal(row.id, termIds[row.index]);
      assert.equal(new Date(row.start + 8 * 3600000).getUTCFullYear(), y);
      assert.ok(row.end - row.start > 14 * day && row.end - row.start < 16 * day);
      assert.deepEqual(termAt(row.start - 1), previous);
      assert.deepEqual(termAt(row.start), row);
      previous = row;
    }
  }
});

test('the light theme shares the same crossing instants with Seasons', () => {
  assert.deepEqual(shared.termIds, termIds);
  for (let year = 2016; year <= 2040; year++) {
    assert.deepEqual(shared.yearTerms(year), yearTerms(year));
    for (const item of yearTerms(year)) assert.deepEqual(shared.termAt(item.start), item);
  }
  assert.equal(shared.termAt(beijing('2041-01-01T00:00')), null);
  assert.equal(shared.termAt(beijing('2015-12-31T23:59')), null);
});

// HKO Almanac, UTC+8. https://www.hko.gov.hk/tc/gts/astron2026/files/2026SolarTerms24.pdf
test('terms switch at the almanac minute, independently of civil midnight', () => {
  for (const [id, stamp] of [
    ['lichun', '2026-02-04T04:02'], ['chunfen', '2026-03-20T22:46'],
    ['xiaoman', '2026-05-21T08:37'], ['xiazhi', '2026-06-21T16:25'],
    ['qiufen', '2026-09-23T08:05'], ['dongzhi', '2026-12-22T04:50'],
  ]) {
    const t = beijing(stamp);
    assert.equal(calendarAt(t).id, id);
    assert.equal(calendarAt(t).start, t);
    assert.notEqual(calendarAt(t - 1).id, id);
  }
  assert.equal(calendarAt(beijing('2026-05-21T00:00')).id, 'lixia');
});

test('each term covers three successive hou without a gap in shorter or longer terms', () => {
  for (const { start, end } of yearTerms(2026)) {
    assert.equal(calendarAt(start).hou, 0);
    assert.equal(calendarAt(start + 5 * day - 1).hou, 0);
    assert.equal(calendarAt(start + 5 * day).hou, 1);
    assert.equal(calendarAt(start + 10 * day).hou, 2);
    assert.equal(calendarAt(end - 1).hou, 2);
    assert.equal(calendarAt(end).hou, 0);
  }
});

// https://www.hko.gov.hk/en/gts/time/conversion.htm
test('lunar New Year, leap months and the 2033 winter-solstice exception use fixed Beijing civil days', () => {
  for (const [stamp, lunar] of [
    ['1901-01-01', '庚子年冬月十一'], ['2000-02-05', '庚辰年正月初一'],
    ['2023-03-22', '癸卯年闰二月初一'], ['2024-02-10', '甲辰年正月初一'],
    ['2025-07-25', '乙巳年闰六月初一'], ['2026-02-17', '丙午年正月初一'],
    ['2026-05-22', '丙午年四月初六'], ['2026-11-08', '丙午年九月三十'],
    // Some ICU versions disagree with HKO by one day on both of these.
    ['2027-02-06', '丁未年正月初一'], ['2030-02-03', '庚戌年正月初一'],
    ['2033-12-22', '癸丑年闰冬月初一'], ['2034-01-20', '癸丑年腊月初一'],
    ['2034-02-19', '甲寅年正月初一'], ['2100-12-31', '庚申年腊月初一'],
  ]) {
    const midnight = beijing(stamp + 'T00:00');
    assert.equal(calendarAt(midnight).lunar, lunar);
    assert.equal(calendarAt(midnight + day - 1).lunar, lunar);
  }
  assert.equal(calendarAt(Date.parse('2026-02-16T15:59:59.999Z')).lunar, '乙巳年腊月廿九');
});

test('all lunar months have 29 or 30 days and each calendar year has one New Year', () => {
  let monthStart, newYears = 0;
  for (let ms = beijing('1901-01-01T00:00'); ms < beijing('2101-01-01T00:00'); ms += day) {
    const { lunar, phase, sunrise, sunset } = calendarAt(ms);
    assert.ok(0 <= phase && phase < 1);
    assert.ok(ms < sunrise && sunrise < sunset && sunset < ms + day);
    if (lunar.endsWith('初一')) {
      if (monthStart != null) assert.ok([29, 30].includes((ms - monthStart) / day));
      if (lunar.endsWith('年正月初一')) newYears++;
      monthStart = ms;
    }
  }
  assert.equal(newYears, 200);
});

// https://www.hko.gov.hk/en/gts/astron2026/files/2026cal05.pdf
test('moon phase matches the four May 2026 events, wrapping at the new moon', () => {
  for (const [stamp, reference, name] of [
    ['2026-05-10T05:10', .75, '下弦月'], ['2026-05-17T04:01', 0, '新月'],
    ['2026-05-23T19:11', .25, '上弦月'], ['2026-05-31T16:45', .5, '满月'],
  ]) {
    const { phase, moonName } = calendarAt(beijing(stamp));
    const error = Math.abs(phase - reference);
    assert.ok(Math.min(error, 1 - error) < .001);
    assert.equal(moonName, name);
  }
});

test('Beijing sunrise and sunset agree with DE440s calculations within one minute', () => {
  for (const [stamp, rise, set] of [
    ['1901-01-01', '07:35', '16:59'], ['2026-05-22', '04:54', '19:29'],
    ['2026-06-21', '04:46', '19:46'], ['2026-12-22', '07:33', '16:53'],
    ['2100-12-31', '07:36', '16:59'],
  ]) {
    const { sunrise, sunset } = calendarAt(beijing(stamp + 'T23:59'));
    assert.ok(Math.abs(sunrise - beijing(stamp + 'T' + rise)) <= 60000);
    assert.ok(Math.abs(sunset - beijing(stamp + 'T' + set)) <= 60000);
  }
});

test('invalid times and out-of-range dates cannot produce an extrapolated calendar', () => {
  for (const t of [null, NaN, Infinity, '2026-05-21', beijing('1900-12-31T23:59'), beijing('2101-01-01T00:00')]) {
    assert.equal(calendarAt(t), null);
  }
  assert.deepEqual(yearTerms(2026.5), []);
  assert.deepEqual(yearTerms(2102), []);
  assert.equal(termAt(NaN), null);
});

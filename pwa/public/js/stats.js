// 工作日集合与月度统计。纯函数，不碰 DOM / IndexedDB / fetch。

import {
  addDays,
  eachDateInMonth,
  isDateString,
  monthBounds,
  monthKind,
  nowInShanghai,
  weekdayMon0,
} from './dates.js';

export const THRESHOLD = 0.3;
export const PRE_ON_SITE_CUTOFF_MINUTES = 15 * 60;
const VALID_STATUSES = new Set(['on_site', 'leave', 'pre_on_site']);

function asEntryMap(entries, label) {
  if (entries === undefined) return new Map();
  if (!Array.isArray(entries)) {
    throw new Error(`${label} 必须是数组`);
  }
  const map = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || !isDateString(entry.date)) {
      throw new Error(`${label} 中存在非法日期`);
    }
    if (map.has(entry.date)) {
      throw new Error(`${label} 中日期重复：${entry.date}`);
    }
    map.set(entry.date, typeof entry.name === 'string' ? entry.name : '');
  }
  return map;
}

function compareRecords(a, b) {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

export function buildCalendarIndex(calendarJson) {
  if (!calendarJson || typeof calendarJson !== 'object') {
    throw new Error('节假日数据不是有效对象');
  }
  if (calendarJson.schemaVersion !== undefined && calendarJson.schemaVersion !== 1) {
    throw new Error('节假日数据 schemaVersion 不支持');
  }
  if (calendarJson.timezone !== undefined && calendarJson.timezone !== 'Asia/Shanghai') {
    throw new Error('节假日数据时区不是 Asia/Shanghai');
  }

  const holidayMap = asEntryMap(calendarJson.holidays, 'holidays');
  const overrideMap = asEntryMap(calendarJson.workdayOverrides, 'workdayOverrides');

  for (const date of overrideMap.keys()) {
    if (holidayMap.has(date)) {
      throw new Error(`节假日与调休补班日冲突：${date}`);
    }
  }

  const dataYears = new Set();
  for (const date of holidayMap.keys()) dataYears.add(Number(date.slice(0, 4)));
  for (const date of overrideMap.keys()) dataYears.add(Number(date.slice(0, 4)));

  return {
    holidayMap,
    overrideMap,
    holidaySet: new Set(holidayMap.keys()),
    overrideSet: new Set(overrideMap.keys()),
    dataVersion: typeof calendarJson.dataVersion === 'string' ? calendarJson.dataVersion : null,
    dataYears,
  };
}

export function isKnownYear(cal, year) {
  return Boolean(cal && cal.dataYears && cal.dataYears.has(Number(year)));
}

export function isWorkday(dateStr, cal) {
  if (!isDateString(dateStr)) return false;
  if (cal.overrideSet.has(dateStr)) return true;
  if (cal.holidaySet.has(dateStr)) return false;
  const weekday = weekdayMon0(dateStr);
  return weekday !== null && weekday <= 4;
}

export function workdaysOfMonth(monthKey, cal) {
  return eachDateInMonth(monthKey).filter((date) => isWorkday(date, cal));
}

export function countWorkdaysBetween(startDate, endDate, cal) {
  if (!isDateString(startDate) || !isDateString(endDate) || startDate > endDate) return 0;
  let count = 0;
  let current = startDate;
  while (current <= endDate) {
    if (isWorkday(current, cal)) count += 1;
    current = addDays(current, 1);
  }
  return count;
}

export function calcNeed(workingDays) {
  return Math.floor((3 * workingDays + 9) / 10);
}

export function calcRatePercent(onSiteDays, workingDays) {
  if (workingDays <= 0) return null;
  // 以 0.1% 为单位的整数半向上舍入，避免浮点误差。
  return Math.floor((2 * onSiteDays * 1000 + workingDays) / (2 * workingDays)) / 10;
}

export function validateMarkInput({ date, status, now, cal }) {
  if (!isDateString(date)) {
    return { ok: false, code: 'bad_date', message: '日期格式应为 YYYY-MM-DD' };
  }
  if (!VALID_STATUSES.has(status)) {
    return { ok: false, code: 'bad_status', message: '状态无效' };
  }
  const current = nowInShanghai(now);
  if (!current) {
    return { ok: false, code: 'bad_now', message: '当前时间无效' };
  }
  const { date: today, minutes } = current;
  const year = Number(date.slice(0, 4));

  if (!isKnownYear(cal, year)) {
    return {
      ok: false,
      code: 'data_pending',
      message: '该年份节假日数据待补，暂不可查看工作日或预标记',
    };
  }
  if (status === 'on_site' && date > today) {
    return {
      ok: false,
      code: 'future',
      message: '未来日期不能标记到岗，只能预到岗或请假',
    };
  }
  if (!isWorkday(date, cal)) {
    return { ok: false, code: 'non_workday', message: '非工作日不可记录' };
  }
  if (
    status === 'pre_on_site' &&
    (date < today || (date === today && minutes >= PRE_ON_SITE_CUTOFF_MINUTES))
  ) {
    return { ok: false, code: 'expired', message: '预到岗已过期，已自动清除' };
  }
  return { ok: true };
}

// 只清理由“已知年份 + 工作日”组成的过期预到岗；非工作日/未知年份属于失效记录，保留给用户清除。
export function collectExpiredPreOnSite(records, { now, cal } = {}) {
  const current = nowInShanghai(now);
  if (!current || !cal) return [];
  const { date: today, minutes } = current;
  const expired = new Set();

  for (const record of Array.isArray(records) ? records : []) {
    if (!record || !isDateString(record.date) || record.status !== 'pre_on_site') continue;
    if (!isKnownYear(cal, record.date.slice(0, 4))) continue;
    if (!isWorkday(record.date, cal)) continue;
    if (record.date < today || (record.date === today && minutes >= PRE_ON_SITE_CUTOFF_MINUTES)) {
      expired.add(record.date);
    }
  }

  return Array.from(expired).sort();
}

export function computeMonthStats({ month, now, records, cal }) {
  const bounds = monthBounds(month);
  const current = nowInShanghai(now);
  if (!bounds || !current) return null;
  const { date: today, minutes } = current;
  const kind = monthKind(month, today);
  const year = Number(month.slice(0, 4));

  // 同一天最多一条记录；数组输入按后写覆盖处理，与 IndexedDB 主键一致。
  const byDate = new Map();
  for (const record of Array.isArray(records) ? records : []) {
    if (!record || !isDateString(record.date)) continue;
    if (record.date.slice(0, 7) !== month) continue;
    byDate.set(record.date, record);
  }

  // 年份未知：不计算 W0/W，所有记录均为失效记录，也不做过期 pre 特判。
  if (!isKnownYear(cal, year)) {
    const invalidRecords = Array.from(byDate.values())
      .map((record) => ({ date: record.date, status: record.status }))
      .sort(compareRecords);
    return {
      w0: null,
      leave_days: 0,
      working_days: null,
      on_site_days: 0,
      need: null,
      remain: null,
      rate_percent: null,
      remaining_workdays: null,
      feasible: null,
      result_status: 'data_pending',
      invalid_records: invalidRecords,
    };
  }

  const workdays = workdaysOfMonth(month, cal);
  const w0 = workdays.length;
  const workdaySet = new Set(workdays);

  let leaveDays = 0;
  let onSiteDays = 0;
  let futureLeaveDays = 0;
  let todayActual = false;
  const invalidRecords = [];

  for (const record of byDate.values()) {
    // 先判工作日：非工作日的 pre 属于配置变更失效记录，不做过期静默跳过。
    if (!workdaySet.has(record.date) || !VALID_STATUSES.has(record.status)) {
      invalidRecords.push({ date: record.date, status: record.status });
      continue;
    }
    if (record.status === 'on_site') {
      if (record.date > today) {
        invalidRecords.push({ date: record.date, status: record.status });
        continue;
      }
      onSiteDays += 1;
      if (record.date === today) todayActual = true;
      continue;
    }
    if (record.status === 'leave') {
      leaveDays += 1;
      if (record.date > today) futureLeaveDays += 1;
      if (record.date === today) todayActual = true;
      continue;
    }
    // pre_on_site 是有效记录，但不计入 A/L/W/S；过期记录自动删除，不进入 invalid_records。
    const expired =
      record.date < today ||
      (record.date === today && minutes >= PRE_ON_SITE_CUTOFF_MINUTES);
    if (expired) continue;
  }

  invalidRecords.sort(compareRecords);

  if (leaveDays > w0) {
    return {
      w0,
      leave_days: leaveDays,
      working_days: 0,
      on_site_days: onSiteDays,
      need: null,
      remain: null,
      rate_percent: null,
      remaining_workdays: null,
      feasible: null,
      result_status: 'data_error',
      invalid_records: invalidRecords,
    };
  }

  const workingDays = Math.max(0, w0 - leaveDays);

  if (kind === 'future') {
    return {
      w0,
      leave_days: leaveDays,
      working_days: workingDays,
      on_site_days: 0,
      need: null,
      remain: null,
      rate_percent: null,
      remaining_workdays: null,
      feasible: null,
      result_status: 'future_month',
      invalid_records: invalidRecords,
    };
  }

  if (workingDays === 0) {
    return {
      w0,
      leave_days: leaveDays,
      working_days: 0,
      on_site_days: onSiteDays,
      need: 0,
      remain: 0,
      rate_percent: null,
      remaining_workdays: null,
      feasible: null,
      result_status: 'no_need',
      invalid_records: invalidRecords,
    };
  }

  const need = calcNeed(workingDays);
  const remain = Math.max(0, need - onSiteDays);
  const ratePercent = calcRatePercent(onSiteDays, workingDays);

  let remainingWorkdays = null;
  let feasible = null;
  let resultStatus;

  if (kind === 'current') {
    // S 起点：今天为工作日、今天没有实际 on_site/leave、且 now < 15:00 时从今天算起；否则明天。
    // 今天只有 pre_on_site 不算“已有实际记录”；预到岗不扣 S。
    const todayIsWorkday = workdaySet.has(today);
    const includeToday = todayIsWorkday && !todayActual && minutes < PRE_ON_SITE_CUTOFF_MINUTES;
    const start = includeToday ? today : addDays(today, 1);
    remainingWorkdays = Math.max(
      0,
      countWorkdaysBetween(start, bounds.end, cal) - futureLeaveDays,
    );
    feasible = remainingWorkdays >= remain;
    if (remain === 0) resultStatus = 'qualified';
    else if (!feasible) resultStatus = 'too_late';
    else resultStatus = 'needs_days';
  } else if (remain === 0) {
    resultStatus = 'qualified';
  } else {
    resultStatus = 'below_target_ended';
  }

  return {
    w0,
    leave_days: leaveDays,
    working_days: workingDays,
    on_site_days: onSiteDays,
    need,
    remain,
    rate_percent: ratePercent,
    remaining_workdays: remainingWorkdays,
    feasible,
    result_status: resultStatus,
    invalid_records: invalidRecords,
  };
}

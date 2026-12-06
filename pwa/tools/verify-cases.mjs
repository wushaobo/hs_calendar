// 零依赖验收脚本：读取 requirement/test-cases.json 的 26 条黄金用例。
// 运行：node tools/verify-cases.mjs

import { readFileSync } from 'node:fs';
import {
  addMonths,
  formatMonthTitle,
  monthBounds,
  monthGrid,
  nowInShanghai,
  todayInShanghai,
  weekdayMon0,
} from '../public/js/dates.js';
import {
  buildCalendarIndex,
  calcRatePercent,
  collectExpiredPreOnSite,
  computeMonthStats,
  isKnownYear,
  isWorkday,
  validateMarkInput,
  workdaysOfMonth,
} from '../public/js/stats.js';

const suite = JSON.parse(
  readFileSync(new URL('../../requirement/test-cases.json', import.meta.url), 'utf8'),
);
const publicHolidays = JSON.parse(
  readFileSync(new URL('../public/data/holidays.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const swSource = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

function deepEqual(actual, expected) {
  if (Object.is(actual, expected)) return true;
  if (typeof actual !== typeof expected) return false;
  if (actual === null || expected === null) return false;
  if (Array.isArray(actual) || Array.isArray(expected)) {
    if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) {
      return false;
    }
    return actual.every((item, index) => deepEqual(item, expected[index]));
  }
  if (typeof actual === 'object') {
    const actualKeys = Object.keys(actual);
    const expectedKeys = Object.keys(expected);
    if (actualKeys.length !== expectedKeys.length) return false;
    return expectedKeys.every((key) => deepEqual(actual[key], expected[key]));
  }
  return false;
}

const failures = [];

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok  ${label}`);
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const cal = buildCalendarIndex(suite.calendar);
const cal2027 = buildCalendarIndex(publicHolidays);

console.log(`黄金用例（${suite.cases.length} 条）`);
for (const testCase of suite.cases) {
  const actual = computeMonthStats({
    month: testCase.month,
    now: testCase.now,
    records: testCase.records,
    cal,
  });
  const current = nowInShanghai(testCase.now);
  const mismatches = [];
  if (!current || current.date !== testCase.today) {
    mismatches.push(
      `now: expected today ${testCase.today} got ${JSON.stringify(current?.date)}`,
    );
  }
  for (const key of Object.keys(testCase.expected)) {
    if (!actual || !deepEqual(actual[key], testCase.expected[key])) {
      mismatches.push(
        `${key}: expected ${JSON.stringify(testCase.expected[key])} got ${JSON.stringify(actual?.[key])}`,
      );
    }
  }
  check(testCase.id, mismatches.length === 0, mismatches.join('; '));
}

console.log('补充断言');
check('addMonths 跨年 +1', addMonths('2026-12', 1) === '2027-01');
check('addMonths 跨年 -1', addMonths('2026-01', -1) === '2025-12');
check(
  'todayInShanghai 按 Asia/Shanghai',
  todayInShanghai(new Date('2026-11-15T16:30:00Z')) === '2026-11-16',
);
check(
  'nowInShanghai 午夜为 00:00',
  nowInShanghai('2026-11-15T16:00:00Z')?.date === '2026-11-16' &&
    nowInShanghai('2026-11-15T16:00:00Z')?.hour === 0 &&
    nowInShanghai('2026-11-15T16:00:00Z')?.minutes === 0,
);
check(
  'nowInShanghai 15:00 边界为 900 分钟',
  nowInShanghai('2026-11-16T15:00:00+08:00')?.minutes === 900 &&
    nowInShanghai('2026-11-16T14:59:00+08:00')?.minutes === 899,
);
check('calcRatePercent 31.25 半向上', calcRatePercent(5, 16) === 31.3);
check('calcRatePercent 21.0526 半向上', calcRatePercent(4, 19) === 21.1);
check('calcRatePercent 30 整', calcRatePercent(6, 20) === 30);
check('formatMonthTitle', formatMonthTitle('2026-11') === '2026 年 11 月');
check('monthBounds 2026-02', monthBounds('2026-02').days === 28);
check('weekdayMon0 2026-11-16 是周一', weekdayMon0('2026-11-16') === 0);

const novGrid = monthGrid('2026-11');
check(
  'monthGrid 2026-11 周日开头（5 行，1 日在首格）',
  novGrid.rows === 5 &&
    novGrid.cells.length === 35 &&
    novGrid.cells[0] === '2026-11-01' &&
    novGrid.cells[29] === '2026-11-30' &&
    novGrid.cells.slice(30).every((cell) => cell === null),
);
const junGrid = monthGrid('2026-06');
check(
  'monthGrid 2026-06 周一在第二格',
  junGrid.rows === 5 &&
    junGrid.cells[0] === null &&
    junGrid.cells[1] === '2026-06-01' &&
    junGrid.cells[30] === '2026-06-30',
);
const decGrid = monthGrid('2026-12');
check(
  'monthGrid 2026-12 前置 2 格',
  decGrid.cells[0] === null &&
    decGrid.cells[1] === null &&
    decGrid.cells[2] === '2026-12-01',
);
const augGrid = monthGrid('2026-08');
check(
  'monthGrid 2026-08 周六首日前置 6 格',
  augGrid.rows === 6 &&
    augGrid.cells[0] === null &&
    augGrid.cells[6] === '2026-08-01',
);

const futureStats = computeMonthStats({
  month: '2026-12',
  now: '2026-11-16T10:00:00+08:00',
  records: [],
  cal,
});
check(
  '未来月返回 future_month',
  futureStats.result_status === 'future_month' &&
    futureStats.w0 === 23 &&
    futureStats.working_days === 23 &&
    futureStats.on_site_days === 0 &&
    futureStats.need === null &&
    futureStats.remain === null &&
    futureStats.rate_percent === null &&
    futureStats.remaining_workdays === null &&
    futureStats.feasible === null,
);

const futureWeekend = validateMarkInput({
  date: '2026-11-21',
  status: 'on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '未来周末到岗优先报未来日期',
  futureWeekend.ok === false && futureWeekend.code === 'future',
);

const futureRecord = computeMonthStats({
  month: '2026-11',
  now: '2026-11-16T10:00:00+08:00',
  records: [{ date: '2026-11-20', status: 'on_site' }],
  cal,
});
check(
  '未来日期记录进入 invalid_records',
  futureRecord.on_site_days === 0 &&
    deepEqual(futureRecord.invalid_records, [{ date: '2026-11-20', status: 'on_site' }]),
);

const futureLeaveStats = computeMonthStats({
  month: '2026-11',
  now: '2026-11-16T10:00:00+08:00',
  records: [{ date: '2026-11-20', status: 'leave' }],
  cal,
});
check(
  '未来请假计入统计且从 S 扣除',
  futureLeaveStats.leave_days === 1 &&
    futureLeaveStats.working_days === 20 &&
    futureLeaveStats.on_site_days === 0 &&
    futureLeaveStats.need === 6 &&
    futureLeaveStats.remain === 6 &&
    futureLeaveStats.rate_percent === 0 &&
    futureLeaveStats.remaining_workdays === 10 &&
    futureLeaveStats.feasible === true &&
    futureLeaveStats.result_status === 'needs_days' &&
    futureLeaveStats.invalid_records.length === 0,
);

const futureLeaveInput = validateMarkInput({
  date: '2026-11-20',
  status: 'leave',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check('未来工作日允许请假', futureLeaveInput.ok === true);

const futureOnSiteInput = validateMarkInput({
  date: '2026-11-20',
  status: 'on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '未来工作日仍拒绝到岗',
  futureOnSiteInput.ok === false && futureOnSiteInput.code === 'future',
);

const futureWeekendLeave = validateMarkInput({
  date: '2026-11-21',
  status: 'leave',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '未来非工作日拒绝请假',
  futureWeekendLeave.ok === false && futureWeekendLeave.code === 'non_workday',
);

const futureMonthLeave = validateMarkInput({
  date: '2026-12-01',
  status: 'leave',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check('已知年份未来月允许请假', futureMonthLeave.ok === true);

const futureMonthUnknown = validateMarkInput({
  date: '2028-01-15',
  status: 'leave',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '未知年份拒绝记录',
  futureMonthUnknown.ok === false && futureMonthUnknown.code === 'data_pending',
);

const preOnSiteFutureInput = validateMarkInput({
  date: '2026-11-20',
  status: 'pre_on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check('未来工作日允许预到岗', preOnSiteFutureInput.ok === true);

const preOnSiteTodayBefore = validateMarkInput({
  date: '2026-11-16',
  status: 'pre_on_site',
  now: '2026-11-16T14:59:00+08:00',
  cal,
});
check('今天 15:00 前允许预到岗', preOnSiteTodayBefore.ok === true);

const preOnSiteTodayAt15 = validateMarkInput({
  date: '2026-11-16',
  status: 'pre_on_site',
  now: '2026-11-16T15:00:00+08:00',
  cal,
});
check(
  '今天 15:00 预到岗过期',
  preOnSiteTodayAt15.ok === false && preOnSiteTodayAt15.code === 'expired',
);

const preOnSitePast = validateMarkInput({
  date: '2026-11-13',
  status: 'pre_on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '过去预到岗过期',
  preOnSitePast.ok === false && preOnSitePast.code === 'expired',
);

const preOnSitePastNonWorkday = validateMarkInput({
  date: '2026-11-14',
  status: 'pre_on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '非工作日预到岗按失效记录处理',
  preOnSitePastNonWorkday.ok === false && preOnSitePastNonWorkday.code === 'non_workday',
);

const preOnSiteUnknown = validateMarkInput({
  date: '2028-01-15',
  status: 'pre_on_site',
  now: '2026-11-16T10:00:00+08:00',
  cal,
});
check(
  '未知年份拒绝预到岗',
  preOnSiteUnknown.ok === false && preOnSiteUnknown.code === 'data_pending',
);

const expiredAt16 = collectExpiredPreOnSite(
  [
    { date: '2026-11-13', status: 'pre_on_site' },
    { date: '2026-11-14', status: 'pre_on_site' },
    { date: '2026-11-16', status: 'pre_on_site' },
    { date: '2026-11-20', status: 'pre_on_site' },
    { date: '2028-01-15', status: 'pre_on_site' },
  ],
  { now: '2026-11-16T16:00:00+08:00', cal },
);
check(
  '过期预到岗只清理已知年份工作日',
  deepEqual(expiredAt16, ['2026-11-13', '2026-11-16']),
);

const expiredAt10 = collectExpiredPreOnSite(
  [{ date: '2026-11-16', status: 'pre_on_site' }],
  { now: '2026-11-16T10:00:00+08:00', cal },
);
check('今天 15:00 前不清理预到岗', expiredAt10.length === 0);

const futureOnSitePreStat = computeMonthStats({
  month: '2026-12',
  now: '2026-11-16T10:00:00+08:00',
  records: [
    { date: '2026-12-15', status: 'on_site' },
    { date: '2026-12-16', status: 'pre_on_site' },
    { date: '2026-12-17', status: 'leave' },
    { date: '2026-12-18', status: 'leave' },
  ],
  cal,
});
check(
  '未来月 on_site 无效、leave 计入、pre 不计',
  futureOnSitePreStat.result_status === 'future_month' &&
    futureOnSitePreStat.w0 === 23 &&
    futureOnSitePreStat.leave_days === 2 &&
    futureOnSitePreStat.working_days === 21 &&
    futureOnSitePreStat.on_site_days === 0 &&
    deepEqual(futureOnSitePreStat.invalid_records, [
      { date: '2026-12-15', status: 'on_site' },
    ]),
);

// 未来月 W=0 仍应为 future_month，而不是 no_need。
const allDecHolidays = [];
for (let d = 1; d <= 31; d += 1) {
  const date = `2026-12-${String(d).padStart(2, '0')}`;
  if (weekdayMon0(date) <= 4) allDecHolidays.push({ date, name: '整月假' });
}
const allDecCal = buildCalendarIndex({ holidays: allDecHolidays, workdayOverrides: [] });
const allDecStats = computeMonthStats({
  month: '2026-12',
  now: '2026-11-16T10:00:00+08:00',
  records: [],
  cal: allDecCal,
});
check(
  '未来月 W=0 仍 future_month',
  allDecStats.result_status === 'future_month' &&
    allDecStats.w0 === 0 &&
    allDecStats.working_days === 0 &&
    allDecStats.need === null &&
    allDecStats.remain === null,
);

const holidayRecord = computeMonthStats({
  month: '2026-10',
  now: '2026-11-16T10:00:00+08:00',
  records: [{ date: '2026-10-01', status: 'on_site' }],
  cal,
});
check(
  '公休假记录进入 invalid_records',
  holidayRecord.on_site_days === 0 &&
    deepEqual(holidayRecord.invalid_records, [{ date: '2026-10-01', status: 'on_site' }]),
);

const historicalQualified = computeMonthStats({
  month: '2026-10',
  now: '2026-11-16T10:00:00+08:00',
  records: ['2026-10-08', '2026-10-09', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15'].map(
    (date) => ({ date, status: 'on_site' }),
  ),
  cal,
});
check(
  '历史月 qualified',
  historicalQualified.result_status === 'qualified' &&
    historicalQualified.remaining_workdays === null &&
    historicalQualified.feasible === null,
);

const duplicateRecord = computeMonthStats({
  month: '2026-11',
  now: '2026-11-16T10:00:00+08:00',
  records: [
    { date: '2026-11-02', status: 'leave' },
    { date: '2026-11-02', status: 'on_site' },
  ],
  cal,
});
check(
  '同日记录后写覆盖',
  duplicateRecord.leave_days === 0 && duplicateRecord.on_site_days === 1,
);

// 构造一个整月没有工作日的日历，验证 no_need / 除零分支。
const noWorkdayHolidays = [];
for (let d = 1; d <= 31; d += 1) {
  const date = `2026-03-${String(d).padStart(2, '0')}`;
  if (weekdayMon0(date) <= 4) noWorkdayHolidays.push({ date, name: '整月假' });
}
const noWorkdayCal = buildCalendarIndex({ holidays: noWorkdayHolidays, workdayOverrides: [] });
const noWorkdayStats = computeMonthStats({
  month: '2026-03',
  now: '2026-03-31T10:00:00+08:00',
  records: [],
  cal: noWorkdayCal,
});
check(
  'W0=0 → no_need',
  noWorkdayStats.w0 === 0 &&
    noWorkdayStats.working_days === 0 &&
    noWorkdayStats.rate_percent === null &&
    noWorkdayStats.result_status === 'no_need',
);

// 2027 数据：test-cases 内嵌 calendar 只有 2026，必须用 PWA 实际打包的 holidays.json。
check('PWA holidays dataVersion 2027.1', publicHolidays.dataVersion === '2027.1');

// 缓存名必须跟随 App 版本，防止改了 public/ 却忘记更新 sw.js。
const swCache = swSource.match(/const CACHE = '([^']+)'/)?.[1];
check('sw.js CACHE 与 App 版本一致', swCache === `hs-calendar-v${pkg.version}`);
const readmeAppVersion = readme.match(/App 版本 \| `([^`]+)`/)?.[1];
check('README App 版本与 package.json 一致', readmeAppVersion === pkg.version);
check('PWA holidays 含 2027 已知年份', isKnownYear(cal2027, 2027));
check(
  '2027-01 / 2027-02 W0',
  workdaysOfMonth('2027-01', cal2027).length === 21 &&
    workdaysOfMonth('2027-02', cal2027).length === 15,
);
check(
  '2027 调休补班日可标记',
  isWorkday('2027-01-31', cal2027) &&
    isWorkday('2027-02-14', cal2027) &&
    validateMarkInput({
      date: '2027-01-31',
      status: 'leave',
      now: '2026-11-16T10:00:00+08:00',
      cal: cal2027,
    }).ok === true,
);
const jan2027Stats = computeMonthStats({
  month: '2027-01',
  now: '2026-11-16T10:00:00+08:00',
  records: [],
  cal: cal2027,
});
check(
  '2027-01 为已知未来月',
  jan2027Stats.result_status === 'future_month' &&
    jan2027Stats.w0 === 21 &&
    jan2027Stats.working_days === 21,
);
check(
  '2027 未来日期可预标记 leave/pre',
  validateMarkInput({
    date: '2027-01-05',
    status: 'leave',
    now: '2026-11-16T10:00:00+08:00',
    cal: cal2027,
  }).ok === true &&
    validateMarkInput({
      date: '2027-01-05',
      status: 'pre_on_site',
      now: '2026-11-16T10:00:00+08:00',
      cal: cal2027,
    }).ok === true,
);
check(
  '2028 仍为未知年份',
  validateMarkInput({
    date: '2028-01-15',
    status: 'leave',
    now: '2026-11-16T10:00:00+08:00',
    cal: cal2027,
  }).code === 'data_pending',
);

if (failures.length > 0) {
  console.error(`\n${failures.length} 项失败：`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('\n全部通过。');
}

# 到岗会疯 · PWA

个人到岗率追踪工具的手机 PWA：`当月到岗天数 ÷ 当月工作日天数 ≥ 30%`，随时回答「本月已到岗几天、还需几天」。

纯静态单页应用，无后端、无账号、无云同步；数据只保存在当前设备的 IndexedDB。可安装到手机主屏，离线可用。

## 版本

| 项 | 值 |
|---|---|
| 展示名 / 短名 | 到岗会疯 / 到岗 |
| 技术标识 | `hs_calendar` |
| App 版本 | `1.0.1` |
| specVersion | `3` |
| holiday dataVersion | `2027.1` |
| 时区 | `Asia/Shanghai` |
| 阈值 | 固定 `0.30` |
| 语言 | `zh-CN` |

### 版本规则

- `App 版本`（`package.json`）、`sw.js` 的 `CACHE`（`hs-calendar-v<App 版本>`）与上表必须一致。
- 修改 `public/` 任意静态资源时至少提升 PATCH；功能或交互变化提升 MINOR；`specVersion` 升级时提升 MAJOR。
- 改完运行 `node tools/verify-cases.mjs`；三者不一致时验收会直接失败。

## 功能

- 月历查看当前月，首屏显示：已到岗 A 天 / 达标需 N 天；工作日共 W 天，到岗占比 R%；剩余可用工作日/状态。
- 今天及以前的工作日 → 底部操作单「清除 / 到岗 / 请假」；当前月及已知年份的未来工作日 → 「清除 / 预到岗 / 请假」。不设取消按钮，点操作单外区域关闭。
- 预到岗只作计划标记：不计入 A/L/W/S；日期格为绿色边框 + 同色 25% 透明度填充，文字「预」，与到岗的实心绿 + 对勾区分。
- 今天 15:00 前，之前预排到今天的预到岗可转为到岗/请假/清除；今天 15:00 及以后、或日期已过去，自动静默删除，不进入失效记录。
- 未来日期不能标记实际到岗；未来请假在已知年份有效，立即计入 L/W/need，并从 S 扣除。
- 未来月份仅限已知年份：显示 `未来月份 / 达标需 N 天` 与 `工作日共 W 天`（W 已扣除有效请假，N=ceil(0.3W)）；可预标记请假/预到岗；未知年份显示「数据待补」，不展示工作日/达标所需，不可标记。
- 到岗与请假互斥；同一天后写覆盖前值；不处理半天假。
- 左右箭头或日历横向滑动切换月份；历史月可修改，但不展示 S/是否来得及。
- 公休假、周末、调休补班日由打包的 `holidays.json` + 程序计算；调休补班日可正常记录，2027-01-31、2027-02-14 也是工作日。
- 失效记录（未来实际到岗、非工作日记录、未知年份记录、节假日配置变化导致记录不再落在工作日）会在统计卡下方提示，可逐条清除，不自动删除。
- PWA：manifest + service worker，离线打开、添加到主屏。
- 无登录、无多人、无提醒/推送、无导出/同步、无桌面端布局。

## 目录

```text
pwa/
├── public/                       # 可直接拖到 Netlify 的完整静态站点
└── tools/
    ├── make_icons.py             # 一次性生成图标，不参与运行时
    └── verify-cases.mjs          # 零依赖验收脚本：跑 test-cases.json 26 条
```

## 本地预览

Service Worker 需要安全上下文（`localhost` 或 HTTPS），**不能直接双击 `index.html` 用 `file://` 打开**。

在 `pwa/` 目录执行：

```bash
python3 -m http.server 4173 --directory public
```

浏览器打开 <http://localhost:4173/>。手机预览可用同一局域网 IP，但非 HTTPS 下 Service Worker 不会注册（页面本身仍可运行）。

## 测试

### 黄金用例（26 条）

```bash
cd pwa
node tools/verify-cases.mjs
```

脚本读取 `../requirement/test-cases.json`，逐条比对 `expected` 的全部字段，并附带时区、15:00 边界、预到岗、未来月、未知年份、2027 数据、`W0=0` 等补充断言。只使用 Node 内置模块，不引入 Jest/Vitest 等测试框架，不参与部署。

### 手动验收清单

1. 打开即当前月；顶部显示已到岗、达标需、工作日、占比、剩余可用工作日/状态。
2. 点今天及以前的工作日 → 操作单 → 到岗/请假/清除，日期格与统计即时更新。
3. 点当前月或已知未来月的未来工作日 → 操作单只有「清除 / 预到岗 / 请假」；点未知年份日期 → 「该年份节假日数据待补…」；点周末/公休假 → 「非工作日不可记录」。
4. 调休补班日（2026-02-14、2026-02-28、2027-01-31、2027-02-14）显示「班」且可标记。
5. 切到历史月可修改，不显示「剩余工作日 / 来得及」。
6. 切到已知未来月（如 2027-01）：第一行「未来月份 / 达标需 7 天」，第二行「工作日共 21 天」，没有第三行；预标记 1 天请假后变为「达标需 6 天」「工作日共 20 天」；切到 2028-01 显示「数据待补」。
7. 同日重复标记直接覆盖；清除后记录消失。
8. 在 DevTools → Application → IndexedDB 手工写入一条周末记录，刷新后出现「失效记录」提示，可清除。
9. 未来到岗写入后进入失效记录；未来请假/预到岗不计入失效记录。
10. 今天已有预到岗（工作日上午）时点击可转为到岗/请假/清除；15:00 后不再显示，也不进失效记录。
11. DevTools → Application → Service Workers → Offline，刷新仍可打开、可记录，IndexedDB 数据保留。
12. Chrome Manifest 面板无错误、可安装；iOS Safari「添加到主屏幕」后 standalone 打开。
13. 360×640、390×844 下页面无横向/纵向滚动；控制台可执行
    `document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight` 验证。
14. 操作单没有取消；今天/过去三按钮为「清除 / 到岗 / 请假」，未来三按钮为「清除 / 预到岗 / 请假」；操作成功不弹 toast；未来/非工作日/数据待补 toast 显示在日历下方，不遮挡日期格。
15. 当前月预排未来请假后：日期格显示「假」、L+1、W/need 更新、剩余可用工作日扣除该天；预到岗不改变 A/L/W/S。
16. 页面不轮询；跨过 15:00 后，下一次操作、切月或重新可见才更新 S。

## 部署到 Netlify（免费子域名）

### 方式：Netlify CLI

1. 在 `pwa/` 目录执行：
   ```bash
   npx --yes netlify-cli@latest login
   npx --yes netlify-cli@latest sites:list
   ```
2. 如果已有 `hs-calendar` 站点，记下它的 Site ID；否则创建：
   ```bash
   npx --yes netlify-cli@latest sites:create --name hs-calendar
   ```
   `hs-calendar` 被占用时，先和用户确认 fallback 名称，不要静默换名。本项目实际使用 `hs-calendar-339`，以 [DEPLOY.md](DEPLOY.md) 为准。
3. 用同一个 Site ID 部署：
   ```bash
   npx --yes netlify-cli@latest deploy --prod --dir=public --site <SITE_ID>
   ```
4. 站点保持 **Public**，不要开启 Password protection。
5. Site ID、URL 和重新部署命令记录在 [DEPLOY.md](DEPLOY.md)；后续必须用同一个 Site ID，保持同一站点/URL/origin，IndexedDB 记录才能延续。

`public/_headers` 对拖拽和 CLI 部署都生效：`sw.js` 不缓存、`index.html` 不缓存、manifest MIME、CSP 与基础安全头。

## 数据位置与备份

- 业务数据：IndexedDB 数据库 `hs_calendar`，对象仓库：
  - `day_records`：`{date, status, updated_at}`，主键 `date`；`status` 为 `on_site` / `leave` / `pre_on_site`
  - `holidays`：`{date, name}`
  - `workday_overrides`：`{date, name}`
- 不使用 localStorage 存业务数据；也不做 localStorage 降级。
- 数据只在当前浏览器/设备；**清除站点数据、卸载 PWA、换设备都会丢失记录**，没有云同步或导出。
- 查看方式：桌面 Chrome DevTools → Application → IndexedDB → `hs_calendar`；手机端无法直接查看。

## 更新节假日数据

1. 用新版 `../requirement/holidays.json` 覆盖 `public/data/holidays.json`，更新 README 的 `holiday dataVersion`。
2. 提升 App 版本（`package.json`），同步 `public/sw.js` 顶部的 `CACHE`（当前 `hs-calendar-v1.0.1`）；验收脚本会校验两者一致。
3. 重新部署。启动时应用会用新 JSON 覆盖 IndexedDB 中的节假日表，不会动 `day_records`。
4. 若配置变化让已有记录不再落在工作日，应用会提示「失效记录」，由用户逐条清除或在新工作日补录。

## 实现口径与取舍

- 公式主体按 `../requirement/conventions.md`：
  - `W0` = 当月工作日集合大小；`W = max(0, W0 - L)`；`need = (3W + 9) // 10`；`remain = max(0, need - A)`；`rate = roundHalfUp(A / W × 100, 1)`。
  - `S` 起点：今天是工作日、今天没有有效实际到岗/请假、且当前时刻早于 15:00 时从今天；否则从明天。`S` = 起点到月末工作日数 − 未来请假日数；预到岗不扣；仅当前月；`feasible = S >= remain`。
  - 状态优先级：`data_pending → data_error → future_month → no_need → qualified → below_target_ended → too_late → needs_days`。
- 预到岗是有效记录但不计入 A/L/W/S；今天只有预到岗不算「今天已有实际记录」。过期预到岗（日期 < 今天，或今天且 15:00 及以后）在启动、切月、点日期、提交、恢复可见时静默清理，不进入 `invalid_records`。
- 未来 `on_site` 一律无效；未来 `leave` 在已知年份有效；非工作日记录无效；未知年份记录无效。失效记录不会自动删除，由提示条逐条清除。
- 未来月（已知年份）只展示「未来月份 / 达标需 N 天」与「工作日共 W 天」；W 为扣除有效请假后的工作日，N=ceil(0.3W) 仅用于展示，`future_month` 的 `need` 输出仍为 `null`；不计算 A/remain/S；未知年份 `w0/working_days` 为 `null`，只显示「数据待补」。
- `S` 不做定时轮询；页面加载、切月、点日期、提交、清除、恢复可见时用当前 `now` 重算；跨过 15:00 后下一次操作/刷新才更新。
- 操作成功后不弹底部 toast；底部 toast 只用于未来/非工作日/数据待补、保存失败、SW 更新。日历底部预留约 56px，toast 显示在日历下方，不遮挡日期格。
- 当前月统计卡保持用户选择的两行文案：`已到岗 A 天 / 达标需 N 天`、`工作日共 W 天，到岗占比 R%`；第三行为剩余可用工作日/最终状态。当前月不再展示「还需 N 天」，`remain` 仍参与状态判定。
- PWA 与 `requirement/journeys.md` 的差异（保持既有产品选择）：无取消按钮、成功操作无 toast、今天不新建预到岗（只允许把之前预排的预到岗转实际状态）。
- 日期一律以 `YYYY-MM-DD` 存储、`MM/DD` 展示（零填充）；跨年时补年份。所有日期/时区运算（含 15:00 判断）集中在 `public/js/dates.js`，固定 `Asia/Shanghai`。
- 记录字段使用 `updated_at`（ISO-8601 UTC），与 `conventions.md` 对齐；月度统计输出仍只包含契约字段。
- 历史月以月历日期格（勾/假/预/班）作为日期明细，不额外做文字列表。
- 打开始终当前月，不记忆上次浏览月份。
- 月历显示以周日为第一列（日、一、二、三、四、五、六）；工作日统计仍按周一至周五。

## 已知限制

- 节假日数据已预置 **2026–2027 全年**；2028 及以后显示「数据待补」，不按「周一至周五」猜测 W0，也不允许标记。
- `requirement/test-cases.json` 内嵌的 `calendar` 只有 2026、`holidayDataVersion` 仍写 `2026.1`；26 条黄金用例使用该测试日历，2027 的断言在本地使用 `public/data/holidays.json`（`2027.1`）。本 PWA 记录的 dataVersion 以实际复制的 `2027.1` 为准。
- 非工作日/未知年份上的预到岗不会自动删除，而是作为失效记录保留，避免把配置变更导致的失效数据静默清掉；用户可在失效提示中清除。
- IndexedDB 不可用（部分无痕模式、存储被禁用）时进入只读错误态，不降级 localStorage。
- iOS/Safari 长期不用的站点可能被系统清理本地数据；无导出/备份能力。
- 设备系统时间错误会导致「今天」和 15:00 判断错误；本应用只负责按 `Asia/Shanghai` 换算时区。
- Netlify 在中国大陆的访问速度和稳定性不保证；这是部署目标本身的限制。
- 无深色模式、无桌面端布局、无多用户/登录、无提醒/推送、无数据导出。
- 修改任何 `public/` 静态资源后，必须提升 `package.json` 的 App 版本并同步 `sw.js` 的 `CACHE`，否则已安装的 PWA 仍会读旧缓存。

## 需求来源

业务规则、字段契约、黄金用例以 `../requirement/` 为准（specVersion `3`）。本目录只读该目录，不修改其中任何文件，也不修改其他方案目录。

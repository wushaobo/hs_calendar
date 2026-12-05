# 方案：PWA（到岗会疯）

> 当前 session 只实现本目录，不修改 `requirement/` 或其他方案目录。

## 开始前按顺序读

1. 本文件（当前方案入口）
2. `../AGENTS.md`
3. `../requirement/README.md`
4. `../requirement/data-model.md`
5. `../requirement/features.md`
6. `../requirement/journeys.md` 的「PWA」一节
7. `../requirement/conventions.md`
8. `../requirement/holidays.json`
9. `../requirement/test-cases.json`

## 方案范围

- 手机浏览器访问，或安装到主屏的 PWA；竖屏优先。
- 打开即当前月；月历 + 顶部统计卡。
- 今天及以前的工作日：到岗 / 请假 / 清除。
- 当前月及已知年份的未来日期：预到岗 / 请假 / 清除；未来日期不提供实际到岗。
- 未来月份仅已知年份可看达标所需/工作日数并预标记；未知年份显示「数据待补」，只读。
- 预到岗不计入 A/L/W/S，过期（含今天 15:00 及以后）静默删除。
- 本地存储使用 IndexedDB，不降级 localStorage；离线可用。
- 无登录、无多用户、无后端、不做跨设备同步。

## 不可越界

- `requirement/` 只读；不改其他方案目录。
- 不引用其他方案的代码、数据库或运行时。
- 必须通过 `requirement/test-cases.json` 的 26 条黄金用例。

## 部署边界

- 开发、测试完成后**不要自动部署上线**；可以提醒用户「已可部署」。
- 只有用户**明确要求部署上线**时，才执行 Netlify 部署；部署必须使用 `DEPLOY.md` 中的同一 Site ID。
- 验证通过、计划里写了部署步骤，都不等于部署授权。

## 交付

- 方案 `README.md`：如何运行、如何测试、数据位置、`specVersion=3`、`holiday dataVersion=2027.1`、已知限制。
- 公休假/调休 JSON 复制到本方案内，运行时不依赖 `../requirement`。

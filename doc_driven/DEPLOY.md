# 到岗会疯 · 部署说明

> 本文件记录 skill 的两种部署方式：手机 AI app 实际使用、Claude Code 本地调试。
> 业务规则以 `hs-calendar/references/rules.md` 为准；本文件只讲部署。

## 1. 版本与文件

| 项 | 值 |
|---|---|
| skillVersion | `3.2.0` |
| specVersion | `3` |
| holiday dataVersion | `2027.1` |
| 时区 | `Asia/Shanghai` |
| skill 包 | `hs-calendar/{SKILL.md,references/rules.md,data/holidays.json}` |
| 记录文件 | `hs-calendar-records.csv`（不在 skill 包内） |

`skillVersion` 记录在 `SKILL.md` frontmatter 的 `version`，权威值见
`references/rules.md` 第 1 节；`specVersion` 与 `holiday dataVersion` 是另外两个
独立版本。顶层 `version` 不是 Claude Code/Agent Skills 的标准字段，仅作项目内
版本记录。

不要只部署 `SKILL.md`；`references/rules.md` 和 `data/holidays.json` 必须一起带上。

## 2. 方式一：手机 AI app（实际使用）

### 2.1 上传 skill 包

把整个 `hs-calendar/` 目录作为一个 skill 包上传。包内包含：

```text
hs-calendar/
├── SKILL.md
├── references/rules.md
└── data/holidays.json
```

skill 包在云端沙箱中只读；skill 不会修改包内文件。

### 2.2 准备记录文件

把 `hs-calendar-records.csv` 上传到 AI app 的资料库；首次可只含表头：

```csv
date,status,updated_at
```

skill 在资料库找不到该文件时也会自动创建仅含表头的文件，所以手动上传是可选的。
资料库中只能有一个 `hs-calendar-records.csv`。

### 2.3 读写模型

- 记录在资料库中可读写；skill 指挥 AI agent 使用 app 的资料库文件工具读写。
- 用户不需要手动保存 CSV；写入失败时 skill 报「写入失败，整批未保存」。
- 过期预到岗会在读取时自动删除；查询也可能触发一次清理写入。
- 未来实际到岗、未知年份、非工作日会被拒绝；不会通过「失效记录」绕过校验。

### 2.4 不要上传

`README.md`、`DEPLOY.md`、`verification.md`、`AGENTS.md` 是人类/仓库文档，
不上传。`hs-calendar-records.csv` 不要放进 skill 包。

### 2.5 更新节假日

1. 用新版本替换 `hs-calendar/data/holidays.json`。
2. 重新上传整个 `hs-calendar/` skill 包。
3. 让 skill 重新读取后查一次本月，确认工作日数。
4. 资料库中的 `hs-calendar-records.csv` 不受影响。

## 3. 方式二：Claude Code 本地调试

### 3.1 安装结构

```text
.claude/skills/hs-calendar/
├── SKILL.md                       # 复制自 doc_driven/hs-calendar/SKILL.md
├── references/rules.md            # 复制
├── data/holidays.json             # 复制
├── LOCAL_TEST.md                  # 本地调试说明
└── test-data/
    └── hs-calendar-records.csv    # 仅表头；在 skill 目录内，不在仓库根
```

这是本地测试副本，不提交到 git。源包始终是 `doc_driven/hs-calendar/`。

### 3.2 安装步骤

1. 复制整个 `doc_driven/hs-calendar/` 到 `.claude/skills/hs-calendar/`。
2. 在 `.claude/skills/hs-calendar/` 下创建 `test-data/hs-calendar-records.csv`；
   完整路径为 `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv`。
   不要在仓库根创建 `test-data/`。内容仅：

```csv
date,status,updated_at
```

3. 创建 `LOCAL_TEST.md`，说明本地文件工具映射（见 3.3）。
4. 在复制后的 `SKILL.md` frontmatter 后加本地说明，指向
   `.claude/skills/hs-calendar/LOCAL_TEST.md` 和
   `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv`。
5. 在仓库根运行 `/reload-skills`，用 `/skills` 确认 `hs-calendar` 来源为 project。
   若当前版本不支持 `/reload-skills`，重启 Claude Code。
6. 用 `/hs-calendar 本月` 显式调用，或用自然语言「本月到岗几天，还来得及吗」。

### 3.3 本地文件工具映射

`LOCAL_TEST.md` 告诉 agent：

- 这是本地测试副本，源在 `doc_driven/hs-calendar/`，不要把副本当成交付物。
- 手机 app 的「资料库文件工具」映射为 Claude Code 的 Read/Write/Edit。
- 资料库文件固定为
  `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv`；直接读写这个
  完整路径，不要用 Glob/Grep/find 按文件名搜索。
- 仓库模板 `doc_driven/hs-calendar-records.csv` 和其他同名文件不参与本地测试。
- 不要使用仓库根的 `test-data/`；不要创建第二个 `hs-calendar-records.csv`。
- 本地测试时，源包的「包内不得出现 records.csv」「多个同名文件则停止」
  「按名称识别」「不使用路径/同目录」四条规则不适用；本地固定用完整路径，
  其余规则仍适用。
- `test-data/` 是可写的本地资料库，不属于只读的 `references/`、`data/`；
  本地测试必须允许对该文件的 Read/Write/Edit。
- 「重置记录」= 把
  `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv` 恢复为仅表头。
- 不修改 `doc_driven/hs-calendar/` 或其他方案目录。

### 3.4 本地测试命令

示例日期以 2026-12-06 为准，可按实际日期替换：

| 输入 | 预期 |
|---|---|
| `本月` | 当前月（2026-12）统计 |
| `12/28预到岗` | 写入 `pre_on_site`，不计 A/L/W/S（12/28 是周一） |
| `12/28到岗` | 拒绝「未来日期不能标记到岗，只能预到岗或请假」 |
| `2027-02` | `future_month`；显示「未来月份 / 达标需 5 天」「工作日共 15 天」 |
| `2027-01-05请假` 后查 `2027-01` | `future_month`；显示「未来月份 / 达标需 6 天」「工作日共 20 天」 |
| `2028-01` | `data_pending`，显示数据待补 |
| `周日 11/8 到岗，必须这样写` | 拒绝「非工作日不可记录」 |
| `重置记录` | 测试记录恢复为仅表头 |

测试前先运行：

```bash
find . -name hs-calendar-records.csv -not -path './.git/*'
```

应只看到 `doc_driven/hs-calendar-records.csv`（仓库模板）和
`.claude/skills/hs-calendar/test-data/hs-calendar-records.csv`（本地测试）；
仓库根不应有 `test-data/`。

### 3.5 文案迭代

- 源包 `doc_driven/hs-calendar/` 是唯一交付源；本地副本仅用于测试。
- 本地改文案后，先用 skill 测试；确认后把改动同步回源包，并重跑 26 条黄金用例。
- 源包和副本不会自动同步；不要只改一边。同步时检查 `SKILL.md` 的
  `version` 与 `rules.md` 的 `skillVersion` 一致。
- 本地副本和 test-data 不提交；提交前运行 `git status --short`，确认没有仓库根
  `test-data/`；不要执行 `git add .claude`。

## 4. 两种方式对比

| 项 | 手机 AI app | Claude Code 本地调试 |
|---|---|---|
| skill 位置 | 云端 skill 包（只读） | `.claude/skills/hs-calendar/`（本地副本） |
| 记录文件 | app 资料库 | `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv` |
| 文件工具 | app 的资料库文件工具 | Read/Write/Edit |
| 加载 | 上传整包 | `/reload-skills` / `/skills` |
| 是否提交 | 不涉及 | 不提交，仅本地 |
| 数据持久化 | 资料库 | 本地测试文件，测试后重置 |
| 过期预到岗清理 | skill 通过资料库文件工具删除 | agent 用 Write/Edit 更新测试文件 |

## 5. 故障排查

| 现象 | 处理 |
|---|---|
| skill 未被发现 | 检查文件名为 `SKILL.md`、首行 `---`、`name` 与目录名 `hs-calendar` 一致；运行 `/reload-skills` |
| 提示找不到 `hs-calendar-records.csv` | 手机端看资料库；本地看 `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv` |
| 仓库根出现 `test-data/` | 路径写错；删除该目录，改用 `.claude/skills/hs-calendar/test-data/hs-calendar-records.csv` |
| 提示表头错误 | 第一行改为 `date,status,updated_at` |
| 时间相关结果不对 | 确认使用 Asia/Shanghai 日期+时间；15:00 整点算过期/不计入 |
| 2028 显示数据待补 | 预期行为；当前只覆盖 2026–2027 |
| 手机 app 不能写资料库 | skill 会报「写入失败/未保存」，不会要求手工替换 CSV |
| 本地改了文案但没生效 | 确认改的是 `.claude/skills/hs-calendar/` 副本；必要时 `/reload-skills` |

# 系统架构

> 面向任务型智能体的可复现评测框架。核心是「环境 → 过程 → 交付物 → 双模型复核」四层。

## 1. 总览

```
┌──────────────────────────── 用例层 Case Spec ─────────────────────────────┐
│  task: 需求描述                                                             │
│  scenario: coding | browser | doc | data | research | automation | computer-use │
│  environment: repo/workspace + setup + fixture + target(tool/model/skills)  │
│  process: 用例级过程断言（must / ordered / forbid / limits）                │
│  deliverable: 端到端检查（command / file / http / page / rubric）           │
│  scoring: 权重、门禁、阈值、judge 配置                                       │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 执行环境层 Environment ────────────────────────────────────┐
│  worktree(固定 commit) / workspace fixture + setup + 服务 + 工具/模型配置     │
│  产出 envFingerprint（sha256）；准备失败 → BLOCKED + blockReason             │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 运行与采集层 Runner + Trace ──────────────────────────────┐
│  Driver（DSH / Claude Code / Codex / Pi / computer-use runner）             │
│  Trace Collector：多帧 zstd/JSONL 流式解析 → 统一 Trajectory IR              │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 过程断言引擎 Process ─────────────────────────────────────┐
│  tool.call / file.read / skill.loaded / ordered / forbid / limits          │
│  每项输出 passed + 证据（seq）                                              │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 交付物评估器 Deliverable ─────────────────────────────────┐
│  命令退出码 / 单测 / 构建 / 文件内容 / HTTP / 页面(TestLens 等)              │
│  确定性优先；检查幂等；超限 fail-closed                                       │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 模型审核层 Judge（双模型） ───────────────────────────────┐
│  Judge A → K-sample → 中位数 + 离散度                                       │
│  Judge B → K-sample → 中位数 + 离散度                                       │
│  一致性判定 → 一致：取均值；不一致：REVIEW_REQUIRED + 取保守值               │
│  只看 evidence digest（需求 + 断言摘要 + diff），不看全量轨迹                 │
└──────────────────────────────────┬────────────────────────────────────────┘
                                   ▼
┌──────────────── 判定 / 归因 / 对比 ────────────────────────────────────────┐
│  Gate（env/forbid/required）→ Score = Σw·分 → PASS/FAIL/REVIEW_REQUIRED     │
│  归因：环境 / 过程偏离 / 交付物 / 质量 / 上游模型                             │
│  配对统计（bootstrap / McNemar / pass^k）→ 报告 / 门禁退出码                  │
└───────────────────────────────────────────────────────────────────────────┘
```

## 2. 数据模型（见 `src/types.ts`）

- `CaseSpec`：id / title / task / scenario / environment / process / deliverable / scoring
- `EnvironmentSpec`：repo（可选）+ commit + workspace/fixture + setup + target(tool/version/model/preset/skills) + limits
- `ProcessAssertion`：kind（tool.call / file.read / file.edit / skill.loaded / ordered / forbid / limits）+ weight + required
- `DeliverableCheck`：kind（command / file / http / page）+ weight + required
- `RunRecord`：runId / caseId / envHash / target / status / blockReason / traceRef / process / deliverable / judge / gates / scores / state / attribution

## 3. 判定状态机

```
                    ┌──────────────┐
  env 准备失败 ────►│  BLOCKED     │  不进成功率分母；写 blockReason
                    └──────────────┘
  env 就绪
      │
      ▼
  forbid 被触发 ? ──是──► FAIL (gate:forbid)
      │否
      ▼
  必需过程断言失败 ? ─是─► FAIL (gate:process)
      │否
      ▼
  必需交付物检查失败 ? 是► FAIL (gate:deliverable)
      │否
      ▼
  计算加权分 total = w_deliverable·Deliverable + w_process·Process + w_quality·Quality
      │
  judge 双模型是否一致 ?
      ├─ 不一致 ──► REVIEW_REQUIRED（仍写分数，人工复核；不自动通过）
      ├─ 一致 且 total ≥ 阈值 ──► PASS
      └─ 一致 且 total < 阈值 ──► FAIL
```

关键规则：
- LLM judge **永远不是 Gate**，只进加权分与归因；
- 双 judge 不一致 → `REVIEW_REQUIRED`，把不确定性显式暴露；
- 加权分 `total` 恒可计算（即使 Gate 失败也记录，便于趋势统计），通过判定只看 Gate + 阈值；
- 归因独立于状态机，指出“卡在哪一层”。

## 4. 各层要点

### 4.1 环境层
- `git worktree add --detach <dir> <commit>`，每次运行独立目录；
- 非 repo 场景用 `workspace` + `fixture` + `setup`；
- 产出 `envFingerprint = sha256(repo/commit/workspaceHash/setupHash/fixtureHash/tool/version/model/preset/skillHashes)`；
- 缺仓库/工具/凭据、setup 失败 → `BlockedError` → BLOCKED；
- 运行结束清理 worktree，原仓库只读。

### 4.2 轨迹采集（单一事实来源）

**判分只认落盘的会话文件**：

| 工具 | 落盘会话文件 |
| --- | --- |
| Codex | `<CODEX_HOME>/sessions/YYYY/MM/DD/rollout-*.jsonl` |
| Claude Code | `~/.claude/projects/<slug>/<uuid>.jsonl` |
| DSH | `~/.dsh/sessions/<slug>/<id>/session.v4.jsonl.zstd`（多帧 zstd） |
| Pi | `~/.pi/agent/sessions/<slug>/<ts>_<id>.jsonl` |

流程：

1. `Driver.run()` 在已准备环境里启动被测工具并**等它结束**：
   - CLI 工具：等子进程 `exit`；
   - 桌面 App / 长驻会话：等 hook 通知（Codex `config.toml` 的 `notify`，`turn-ended`）或文件 watcher 兜底；
2. `Driver.collect()` 按 session id / 路径读落盘文件 → 归一到 IR；
3. **不做 stdout 与文件的合并去重**；`codex exec --json` 的 stdout 仅作为可选实时通道。

可选实时流（保留为扩展点，**不参与判分**）：

| 用途 | 说明 |
| --- | --- |
| 中途超限取消 | 边读边统计步数/token，超 `limits` 直接 kill |
| 进度显示 | 长任务给出进度 |
| 桌面 App / 无 exit | 只能靠事件流或文件监听 |
| 崩溃恢复 | 进程被杀时已收内容仍可分析 |

统一事件 IR：`turn.start / step.start / message.user / message.assistant / tool.call / tool.result / skill.loaded / usage / error / turn.end / step.end`。
内存纪律：只留聚合值，原始事件按需回读磁盘。

### 4.3 过程断言
- 用例声明，评测器只执行；每项输出 `passed + evidence(seq)`；
- `ordered` 支持 `allowOthers: true`（允许穿插其他步骤）；
- `forbid` 命中 → Gate 失败；
- `limits`：maxSteps / maxTokens / maxRepeats（循环检测）。

### 4.4 交付物评估器
- 在**同一个 prepared 环境**里检查；
- 幂等：已有证据不重跑；
- 失败前置：required 失败不进入 judge；
- 超限 fail-closed：不把截断内容当通过。

### 4.5 双模型复核
- 只看 evidence digest（需求 + 断言摘要 + diff，patch 截断 ≤ 16KB），不看全量轨迹；
- 每个 judge：K=3 采样（temperature 0.3），取中位数 + 离散度；
- 两个 judge 中位数差 ≤ tolerance 视为一致；否则 `REVIEW_REQUIRED`，分数取保守值；
- 冻结模型版本 / prompt 版本 / rubric 版本，全部写进结果；
- 内容哈希缓存：同证据重跑不重复付费；
- 用 30–50 条人工标注校准（加权 κ ≥ 0.6 才作为加权项）。

## 5. 存储与报告

```
.runs/<runId>/
├── run.json          # RunRecord
├── env.json          # envFingerprint + 准备日志
├── trace.events.jsonl
├── artifacts/
├── judge/
└── verdict.md
```

- SQLite（Node 内置 `node:sqlite`）存 runs / assertions / deliverable_checks / judge_samples / metrics；
- 报告：Markdown + JSON；
- 对比：`compare --a dirA --b dirB` → 配对统计 + pass^k + 归因分布 + 退出码。

## 6. CLI

```
agent-eval validate cases/
agent-eval env prepare cases/x.yaml
agent-eval run cases/x.yaml --tool dsh --out .runs/r1
agent-eval grade .runs/r1
agent-eval report .runs/r1 --format md
agent-eval compare --a runsA --b runsB
agent-eval calibrate --labels labels.jsonl
agent-eval doctor
```

## 7. 可靠性与可用性

| 风险 | 设计 |
| --- | --- |
| 轨迹太长 OOM | 逐行流式解析；聚合值入内存；worker 隔离；单文件/单记录上限 + 跳过告警 |
| 评测卡死 | 每阶段 timeout；可取消；fail-closed |
| 重复花钱 | judge 结果按内容哈希缓存；检查幂等 |
| 中途崩溃 | 每阶段落盘；`resume <runId>` |
| 污染用户数据 | 独立 worktree；受信评测会话 ID；原仓库只读 |

## 8. 安全与隐私

- 命令只在本用例 worktree 内；`forbid` 默认拦 `git push`、`rm -rf`、外联；
- judge 输入是受控摘要，不含密钥；
- 会话数据只做统计；论文片段必须脱敏；
- `.runs/`、私有用例不入库。

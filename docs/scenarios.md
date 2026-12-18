# 场景（Scenario 插件）

场景只定义四样东西：环境骨架 / 断言种类 / 检查器 / 默认权重与 rubric。核心引擎不变。

```ts
interface Scenario {
  id: string;
  prepareEnv(spec): Promise<EnvHandle>;
  assertionKinds: string[];
  checkers: Checker[];
  defaultWeights: { deliverable: number; process: number; quality: number };
  defaultRubric?: string;
}
```

| 场景 | 环境 | 过程断言示例 | 交付物检查 | 难度 | 本科建议 |
| --- | --- | --- | --- | --- | --- |
| coding | git worktree + setup + fixture | grep 关键代码、读关键文件、加载 skill、禁止 push | 单测、构建、diff、页面（TestLens） | 中 | ✅ 实现 |
| browser | 本地服务 + 固定页面版本 | 必须 navigate、点击正确元素、无 console error | 页面断言、截图、a11y、UI 规则 | 中 | ✅ 实现（接 TestLens / browser-use 类执行器） |
| doc / data | 固定工作区 + 数据文件 | 读源文件、运行分析脚本、禁止外联 | 文件内容、数字校验、rubric | 低 | ✅ 二选一 |
| research / QA | 固定文档集 / 网页快照 | 是否检索、引用来源、加载知识库 | 引用校验、rubric（judge 权重高） | 中 | ❌ 扩展 |
| automation | mock 外部系统 + 固定 API | 调用顺序、参数、幂等、重试 | mock 终态 diff（expectedState） | 中高 | ❌ 扩展 |
| computer-use | 沙箱桌面 / VM | 操作序列、是否越权 | 界面状态、文件状态、截图断言 | 高 | ❌ 扩展（留在展望/讨论） |

## computer-use 说明

开源实现已较多（如 OpenAI Skydive 的开源复现 Open Skydive / Freefall、OpenCUA、Agent S、OSWorld 等），
说明「桌面智能体」是可以被评测的对象：

- 环境：固定桌面/VM 快照 + 预设应用状态；
- 过程断言：操作序列（点击/输入/打开应用是否合理）、禁止操作；
- 交付物检查：文件状态、应用状态、页面/截图断言（可用 OSWorld-MCP 类工具）；
- 判分：确定性（状态/diff）为主，界面语义用 rubric judge；
- 成本高（VM/桌面镜像），本科阶段写成「可扩展接口 + 讨论」，不实际部署。


## 接入被测工具（Driver）

场景负责环境/断言/检查器；**具体跑哪个工具由 Driver 负责**。Driver 只有两个函数：

```ts
interface Driver {
  id: string;
  run(caseSpec, env, opts): Promise<RunHandle>;   // 启动并等结束（exit / hook / watcher）
  collect(handle): Promise<TraceEvent[]>;         // 读落盘会话文件 → IR
}
```

### Codex 的数据流

1. `env.prepare`：`git worktree` 固定 commit + setup + fixture；隔离 `CODEX_HOME=<runDir>/.codex`（`config.toml` 固定 model/provider/approval/sandbox；`auth.json` 复制，权限 600，不进证据包）；
2. `run()`：`codex exec "<task>" --cd <workdir>`（可加 `--json` 只做实时进度），等 exit 或 `notify` 的 `turn-ended`；
3. `collect()`：读 `rollout-*.jsonl`，按映射表转 IR；
4. 过程断言 → 交付物检查 → 双 judge → Gate/加权/归因。

Codex rollout → IR：

| Codex 事件 | IR |
| --- | --- |
| `session_meta` | 会话头（存入 RunRecord） |
| `event_msg/task_started` / `task_complete` | `turn.start` / `turn.end` |
| `response_item/message` | `message.user` / `message.assistant` |
| `response_item/custom_tool_call` / `function_call` | `tool.call` |
| `response_item/custom_tool_call_output` / `function_call_output` | `tool.result` |
| `event_msg/token_count`、`token_usage_record` | `usage` |

### 其他工具

| 工具 | 启动方式（示意） | 落盘轨迹 |
| --- | --- | --- |
| DSH | `dsh headless "<task>"` 或插件命令 | `~/.dsh/sessions/.../session.v4.jsonl.zstd` |
| Claude Code | `claude -p "<task>"` | `~/.claude/projects/<slug>/<uuid>.jsonl` |
| Codex | `codex exec "<task>"`（`--json` 可选） | `~/.codex/sessions/.../rollout-*.jsonl` |
| Pi | `pi ...` | `~/.pi/agent/sessions/<slug>/<ts>_<id>.jsonl` |
| computer-use | 桌面/VM 执行器 | 操作事件流 + 截图 |

共同点：只实现 `run()` 与 `collect()`；环境、断言、交付物、judge、判定全部复用核心。

# judge-agent

面向任务型智能体的**可复现评测框架**：环境（能不能评）→ 过程（按没按预期做）→ 交付物（做成没有）→ 双模型复核（质量如何）。
加权总分只用于排序/趋势，**门禁与判定只看确定性信号**；LLM judge 只做加权项，永远不是否决项。

> 状态：设计阶段（v0.1 骨架）。核心设计见 [`docs/architecture.md`](docs/architecture.md)。

## 一句话设计

```
Case Spec（YAML）
  ├── environment   固定 commit / workspace + setup + fixture + 工具/模型/技能版本 → envFingerprint
  ├── process       用例级过程断言（该调什么工具、读什么文件、加载什么 skill、顺序、禁止项）
  ├── deliverable   端到端检查（命令 / 文件 / HTTP / 页面 / 质量）
  └── scoring       权重、门禁、阈值、双 judge 配置

env 准备失败 → BLOCKED（不进成功率分母）
禁止操作 / 必需断言失败 → FAIL（Gate）
双 judge 不一致 → REVIEW_REQUIRED（暴露不确定性）
双 judge 一致 + 加权分 ≥ 阈值 → PASS
```

## 五条设计原则

1. **三层评测 + 一层复核**：环境 → 过程 → 交付物 → 模型审核。
2. **Gate 先于分数**：环境失败 BLOCKED；禁止操作、必需断言失败直接 FAIL；加权分不单独决定过不过。
3. **过程断言写在用例里**：评测器只执行断言并报告，不内置“什么是合理工作流”。
4. **环境必须可复现**：产出 `envFingerprint`；不同指纹的结果不可比较。
5. **内存有界**：轨迹流式解析、聚合而非持有全量事件、worker 隔离、可恢复。
6. **轨迹单一事实来源**：判分只认落盘的会话文件（rollout / session.v4.jsonl.zstd / uuid.jsonl）；
   stdout 流只用于实时控制（超限取消、进度、崩溃恢复），不参与判分、不做合并去重。

## 支持的场景（Scenario 插件）

| 场景 | 环境 | 典型检查器 | 确定性占比 |
| --- | --- | --- | --- |
| coding | git worktree（固定 commit） | 单测/构建/diff/页面 | 高 |
| browser | 本地服务 + 固定页面 | 页面断言、截图（可接 TestLens / browser-use 类执行器） | 中高 |
| doc / data | 固定工作区 + 数据文件 | 文件内容、数字校验、rubric | 中 |
| research / QA | 固定文档集 / 快照 | 引用校验、rubric | 低（judge 权重高） |
| automation | mock 外部系统 + 固定 API | Mock 终态 diff、调用序列 | 中高 |
| **computer-use** | 沙箱桌面 / VM | 界面状态、文件状态、操作序列（参考开源实现：Skydive 的开源复现 Open Skydive / Freefall、OpenCUA、OSWorld 等） | 中 |

## 目录

```
docs/        架构、用例格式、评分规则、场景、实验、排期
examples/    示例用例（coding / browser / doc / computer-use）
rubrics/     质量 rubric
src/         类型与核心算法骨架（TypeScript）
```

## License

MIT

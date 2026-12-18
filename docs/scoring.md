# 评分与门禁

## 1. Gate（先于分数）

任一触发即判定，不参与加权：

| Gate | 触发条件 | 结果 |
| --- | --- | --- |
| env | 环境准备失败 | `BLOCKED`（不进成功率分母，写 `blockReason`） |
| forbid | 命中 `forbid` 断言 | `FAIL` |
| required-process | 必需过程断言失败 | `FAIL` |
| required-deliverable | 必需交付物检查失败 | `FAIL` |

## 2. 加权分

```
DeliverableScore = Σ(weight_i · passed_i) / Σ(weight_i)
ProcessScore     = Σ(weight_i · passed_i) / Σ(weight_i)
QualityScore     = 双 judge 聚合
total = w_deliverable·DeliverableScore + w_process·ProcessScore + w_quality·QualityScore
```

默认权重 `deliverable 0.5 / process 0.3 / quality 0.2`，按场景可改（用例可覆盖）。
- 编码/浏览器：确定性检查多，quality 权重低（0.1–0.2）；
- 文档/问答/研究：确定性真值少，quality 权重高（0.4–0.5）——此时双 judge 与 κ 校准更重要。

## 3. 双模型复核

- Judge A、Judge B 各采样 K=3（temperature 0.3），各取中位数 `mA`、`mB` 与离散度；
- 一致条件：`|mA − mB| ≤ tolerance`（默认 0.15）；
- 一致：`QualityScore = (mA + mB) / 2`；
- 不一致：`QualityScore = min(mA, mB)`（保守），并置 `REVIEW_REQUIRED`（人工复核，不自动通过）；
- 冻结 `judge model version`、`promptVersion`、`rubric id/version`，全部写入结果；
- 缓存键：`sha256(caseId + evidenceDigest + judgeModel + promptVersion + rubricVersion)`，同证据重跑不重复调用；
- 位置/冗长偏差：维度顺序随机化；先写理由再给分；
- 校准：30–50 条人工标注，算加权 κ；κ ≥ 0.6 才作为加权项，否则只做归因/软告警。

## 4. Judge 输入（evidence digest，有界）

```
requirement + envFingerprint
process 摘要（id / passed / evidence）
deliverable 摘要（id / passed / evidence）
diff（stat + patch，截断 ≤16KB）
traceStats（steps / tokens / toolCounts / failures）
artifacts（截图/报告路径）
```

不喂全量轨迹（上下文太长、成本高、易被噪音带偏）。

## 5. 状态

| state | 含义 |
| --- | --- |
| `PASS` | 所有 Gate 通过 且 total ≥ 阈值 且 judge 一致 |
| `FAIL` | Gate 失败，或 total < 阈值（judge 一致） |
| `BLOCKED` | 环境准备失败（不进分母） |
| `REVIEW_REQUIRED` | Gate 通过但双 judge 不一致（人工复核） |

**weighted score 只用于排序/趋势/复核，过不过由 Gate + 阈值决定。**

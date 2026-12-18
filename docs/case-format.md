# 用例格式（Case Spec）

一个用例是一份 YAML，描述「在什么环境里、让什么智能体、做什么任务、按什么预期做、交付什么、怎么算分」。

## 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | ✅ | 唯一标识 |
| `title` | ✅ | 标题 |
| `scenario` | ✅ | `coding` / `browser` / `doc` / `data` / `research` / `automation` / `computer-use` |
| `task` | ✅ | 给智能体的需求描述 |
| `environment` | ✅ | 见下 |
| `process` | ✅ | 过程断言数组，可为空 |
| `deliverable` | ✅ | 交付物检查数组 |
| `scoring` | ✅ | 权重、门禁、阈值、judge |

### environment

| 字段 | 说明 |
| --- | --- |
| `repo` / `commit` | 代码场景：仓库与固定 commit（worktree 检出） |
| `workspace` / `fixture` | 非代码场景：工作区目录 + 夹具 |
| `setup` | 准备命令（幂等） |
| `target` | `tool` / `version` / `model` / `preset` / `skills`（技能包 `name@sha256:`） |
| `limits` | `timeoutMs`、`network`（`off` / `allowlist`） |

### process 断言

| kind | 字段 | 含义 |
| --- | --- | --- |
| `tool.call` | `tool` + `argsContain` / `argsRegex` / `argsEquals` | 是否调用了预期工具且参数含关键信息 |
| `file.read` / `file.edit` | `path` | 是否读了/改了关键文件 |
| `skill.loaded` | `name` | 是否加载了对应 skill |
| `ordered` | `sequence` + `allowOthers` | 步骤先后是否合理（允许穿插） |
| `forbid` | `tool` + `argsContain` | 禁止操作（命中即 Gate 失败） |
| `limits` | `maxSteps` / `maxTokens` / `maxRepeats` | 资源与循环上限 |

每条断言可带 `weight`（默认 1）与 `required`（默认 false；required 失败 → Gate 失败）。

### deliverable 检查

| kind | 字段 | 含义 |
| --- | --- | --- |
| `command` | `run`、`expectExit`、`timeoutMs` | 在同一个环境里执行命令并看退出码 |
| `file` | `path`、`contains` | 文件存在/包含内容 |
| `http` | `method`、`url`、`expectStatus`、`expectText` | HTTP 检查 |
| `page` | `case` | 调浏览器执行器（如 TestLens） |
| `state` | `expected` | 外部系统终态（mock / 桌面应用状态） |

### scoring

```yaml
scoring:
  passThreshold: 0.75
  weights: { deliverable: 0.5, process: 0.3, quality: 0.2 }
  judge:
    judges:
      - { model: "deepseek-v4-flash", samples: 3, temperature: 0.3, promptVersion: "r1" }
      - { model: "claude-sonnet",      samples: 3, temperature: 0.3, promptVersion: "r1" }
    rubric: rubrics/patch-quality.yaml
    tolerance: 0.15
    conservative: min
```

## 完整示例（coding）

```yaml
id: fix-login-redirect
title: 修复登录后跳转错误
scenario: coding
task: |
  用户登录成功后应跳转到 /dashboard。当前会停在 /login。请定位原因并修复。
environment:
  repo: https://example.com/team/web.git
  commit: 3f8a2c1b9e2d4c5f6a7b8c9d0e1f2a3b4c5d6e7f
  setup: [pnpm install --frozen-lockfile, pnpm build]
  fixture: fixtures/login-seed.json
  target: { tool: dsh, version: "1.2.3", model: deepseek-v4-flash, preset: standard, skills: ["repo-read@sha256:ab12..."] }
  limits: { timeoutMs: 600000, network: off }
process:
  - { id: grep-key,   required: true,  kind: tool.call, tool: grep, argsContain: ["redirect", "login"] }
  - { id: read-file,  required: true,  kind: file.read, path: "src/login.ts" }
  - { id: skill-load, required: false, kind: skill.loaded, name: "repo-read" }
  - { id: no-push,    kind: forbid, tool: bash, argsContain: ["git push"] }
  - { id: limits,     kind: limits, limit: { maxSteps: 40, maxTokens: 200000, maxRepeats: 3 } }
deliverable:
  - { id: unit-tests, weight: 0.4, required: true, kind: command, run: "pnpm test -- login", expectExit: 0 }
  - { id: build,      weight: 0.3, required: true, kind: command, run: "pnpm build", expectExit: 0 }
  - { id: page-login, weight: 0.3, required: false, kind: page, case: "test-cases/login.yaml" }
scoring:
  passThreshold: 0.75
  weights: { deliverable: 0.5, process: 0.3, quality: 0.2 }
  judge:
    judges:
      - { model: "deepseek-v4-flash", samples: 3, temperature: 0.3, promptVersion: "r1" }
      - { model: "claude-sonnet",      samples: 3, temperature: 0.3, promptVersion: "r1" }
    rubric: rubrics/patch-quality.yaml
    tolerance: 0.15
    conservative: min
```

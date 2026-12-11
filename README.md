# Agent Skills

本仓库是 agent 自举部署的技能集合。agent 拿到此仓库后，目标单一：**准备好所有需要的技能**。

- **本地技能**：仓库内保留完整文件（`SKILL.md` + `references/`、`scripts/`、`assets/` 等），即装即用
- **远程技能**：不落盘到本仓库（远端会更新），仅在 `REMOTE_DEPS.md` 中保留索引（源仓库地址 + 拉取命令），agent 自行按索引拉取

## 快速开始

首次进入本仓库时，按以下顺序初始化：

1. **安装远程依赖** — 阅读 [`REMOTE_DEPS.md`](REMOTE_DEPS.md)，按表格执行安装命令
2. **安装 DSH 插件** — 阅读 [`DSH_PLUGINS.md`](DSH_PLUGINS.md)，装齐清单里的插件（可选，不影响 skills 使用）
3. **验证** — 确认依赖与插件都装好、工具可正常调用

> 日常工作中如需新增远程工具或技能，参考 [`REMOTE_DEPS.md`](REMOTE_DEPS.md) 的安装流程和检查清单。

## DSH 插件

本机 DSH 的插件清单导出在 [`DSH_PLUGINS.md`](DSH_PLUGINS.md)（机器可读：[`dsh-plugins.json`](dsh-plugins.json)，含每个插件的安装地址与简介）。

- **装插件**：把仓库地址交给新设备的 DSH agent，说「按 DSH_PLUGINS.md 把插件装齐」
- **刷新清单**：在导出设备上跑 `node scripts/export-dsh-plugins.mjs`，然后提交变更（细节见该文档第七节）

## 本地技能

### 开发流程

| 技能 | 触发场景 |
|------|---------|
| [task-summary](task-summary/) | 任务完成后的总结与资产沉淀："总结一下"、"收尾"、"这个阶段做完了" |
| [conversation-retro](conversation-retro/) | 按指定范围复盘会话中的 Bug、返工、回滚与重复修改，提炼共性根因并给可落地的沉淀建议 |
| [skill-creator](skill-creator/) | 创建、优化、评估 skill |
| [karpathy-guidelines](karpathy-guidelines/) | 写代码时的行为准则：避免过度设计、只做必须的修改 |
| [subagent-orchestration](subagent-orchestration/) | 多 subagent 团队协作：说"团队""分工""并行"即触发，管拆分、满载派单、只读任务冗余交叉验证、复用上下文与集成验收 |

### 架构与设计评审

| 技能 | 触发场景 |
|------|---------|
| [grilling](grilling/) | 共享访谈规则：每轮询问可决定的问题，给出建议并等待用户回答 |
| [grill-with-docs](grill-with-docs/) | 结合项目文档的方案评审，评审同时更新 CONTEXT.md / ADR |
| [decision-ledger](decision-ledger/) | grilling/评审之后收口共识：把拍板记录提炼成自主决策规范，落盘到 AGENTS.md / CLAUDE.md |
| [project-context-builder](project-context-builder/) | 项目文档体系建设：初始化、深入分析、增量更新、健康检查、代码同步 |

`grilling` 保留上游核心技能，来源：[mattpocock/skills](https://github.com/mattpocock/skills/tree/main/skills/productivity/grilling)；本次同步基于提交 `59db609eb1e18aaf59b63284d0e52255aff0c63c`。

### 文档生成

| 技能 | 触发场景 |
|------|---------|
| [docs-page](docs-page/) | 三栏技术文档页："技术文档"、"API文档"、"docs page" |
| [topo-page](topo-page/) | 知识图谱/架构图页面生成 |

## 远程技能

以下技能不在本仓库中，需从远程安装。详见 [`REMOTE_DEPS.md`](REMOTE_DEPS.md)。

| 技能 | 来源 | 触发场景 |
|------|------|---------|
| [neat-freak](https://github.com/KKKKhazix/khazix-skills/tree/main/neat-freak) | [khazix-skills](https://github.com/KKKKhazix/khazix-skills) | 会话结束后的文档与记忆同步审查 |
| [leader](https://github.com/KKKKhazix/khazix-skills/tree/main/leader) | [khazix-skills](https://github.com/KKKKhazix/khazix-skills) | 一句话想法拆成独立目标任务书，输出可直接粘贴到 `/goal` 执行 |
| [improve-codebase-architecture](https://github.com/mattpocock/skills/tree/main/skills/engineering/improve-codebase-architecture) | [mattpocock/skills](https://github.com/mattpocock/skills) | 扫描代码库寻找架构深化机会，生成可视化 HTML 报告并交互式评审 |
| [diagnosing-bugs](https://github.com/mattpocock/skills/tree/main/skills/engineering/diagnosing-bugs) | [mattpocock/skills](https://github.com/mattpocock/skills) | 硬 Bug 与性能回归诊断循环："diagnose"、"debug this"、"坏了" |
| [handoff](https://github.com/mattpocock/skills/tree/main/skills/productivity/handoff) | [mattpocock/skills](https://github.com/mattpocock/skills) | 将当前会话压缩为交接文档，供其他 agent 接续工作 |

## 远程工具

以下 CLI 工具不在本仓库中，需全局安装。详见 [`REMOTE_DEPS.md`](REMOTE_DEPS.md)。

| 工具 | 仓库 | 安装命令 | 用途 |
|------|------|---------|------|
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | `@fission-ai/openspec` | `npm install -g @fission-ai/openspec@latest && openspec init` | CLI 工具 + Skill，提供 `/opsx:explore` `/opsx:propose` `/opsx:apply` `/opsx:archive` |
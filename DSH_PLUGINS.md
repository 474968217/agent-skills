# DSH 插件清单

> 本文件由 `scripts/export-dsh-plugins.mjs` 生成，**不要手改**；要改内容请改 `dsh-plugins.json` 后重新生成。

从 `desktop` profile 导出（2026-11-22 13:04:02+08:00），共 **22** 个插件，其中内网插件 2 个。

每个插件是做什么的，见 `dsh-plugins.json` 的 `title` 字段。

**怎么用**：在新设备的 DSH 里把仓库地址交给 agent，说「按这个仓库的 DSH_PLUGINS.md 把插件装齐」即可；agent 读机器可读的 `dsh-plugins.json`，照第二节执行。

清单**不锁版本**：安装方一律取 latest。`lastVerified` 是导出时本机的版本，仅供排障，安装时忽略。

## 一、安装前提

- DSH 已安装，且能打开插件页（桌面端或 CLI 所在设备）
- 安装会写 profile 目录（`~/.dsh/profiles/<name>/package.json`），需要 `danger-full-access` 或当次批准
- `dsh plugin` 依赖 profile 目录里的 pnpm；缺失时按 DSH 启动器提示处理

## 二、agent 执行契约

按顺序执行，不要跳步：

1. **读清单**：本地 clone 仓库，或 `https://raw.githubusercontent.com/474968217/agent-skills/main/dsh-plugins.json`；GitHub 不通时用 `https://cdn.jsdelivr.net/gh/474968217/agent-skills@main/dsh-plugins.json`。
2. **探测网络**：按 `host` 去重，5s 超时。git/github 源用 `git ls-remote`，npm registry 用 HTTP GET。不可达的 host 记下来，下面整组跳过。
3. **读目标机已装**：目标 profile 的 `package.json` 里 `dependencies` 已存在的包**默认跳过**（用户明确要求刷新时才重装）。
4. **逐条安装**：
   - 有 `plugin_manager` 工具时：`install_bundle({ spec })`（官方路径，自动写依赖与 `dsh.profile.bundles`）
   - 否则：`dsh plugin add <spec>`；条目带 `registry` 时追加 `--registry=<registry>`。**装完必须把包名补进 `dsh.profile.bundles`**（纯 pnpm add 不会让插件生效），并保证 JSON 合法。
5. **收尾**：HMR 未开启时安装后需要重启 DSH 才生效——**提示用户重启，不要自行重启**。
6. **报告**：输出四分类表 `installed / already-present / unreachable / failed`，每行附实际装到的版本（读 `node_modules/<pkg>/package.json`）。

> 权限说明：整批安装前一次性征求授权即可，不要逐条打断。

## 三、清单

| 插件 | 安装地址 | 网络 | 本机启用 | 备注 |
|------|---------|------|---------|------|
| <code>@changfenhuang/dsh-annotation</code> | <code>@changfenhuang/dsh-annotation@latest</code> | 公网 | — |  |
| <code>@deepseek-ai/dsh-subagent-codex</code> | <code>@deepseek-ai/dsh-subagent-codex@latest</code> | 公网 | ✅ |  |
| <code>@dsh-market/plugin</code> | <code>@dsh-market/plugin@latest</code> | 公网 | ✅ |  |
| <code>@linxin666/dsh-client-ui-skill-explorer</code> | <code>@linxin666/dsh-client-ui-skill-explorer@latest</code> | 公网 | ✅ |  |
| <code>@linxin666/dsh-client-ui-task-board</code> | <code>@linxin666/dsh-client-ui-task-board@latest</code> | 公网 | ✅ |  |
| <code>@ltao0829/dsh-task-notify</code> | <code>@ltao0829/dsh-task-notify@latest</code> | 公网 | ✅ |  |
| <code>@michengai/dsh-agency-agents</code> | <code>@michengai/dsh-agency-agents@latest</code> | 公网 | ✅ |  |
| <code>@xmanrui/dsh-im</code> | <code>@xmanrui/dsh-im@latest</code> | 公网 | ✅ |  |
| <code>@zhangfengshun/dsh-remote-ssh</code> | <code>@zhangfengshun/dsh-remote-ssh@latest</code> | 公网 | ✅ |  |
| <code>billion-context</code> | <code>billion-context@latest</code> | 公网 | ✅ |  |
| <code>ds-bot</code> | <code>ds-bot@latest</code> | 公网 | ✅ |  |
| <code>dsh-better-sidebar</code> | <code>dsh-better-sidebar@latest</code> | 公网 | ✅ |  |
| <code>dsh-client-ui-quote</code> | <code>dsh-client-ui-quote@latest</code> | 公网 | ✅ |  |
| <code>dsh-context</code> | <code>dsh-context@latest</code> | 公网 | ✅ |  |
| <code>dsh-digit-human</code> | <code>git+https://git.huya.info/lujianjie/dsh-digital-human-tool.git</code> | 内网 | ✅ | 公司 GitLab 仓库，装默认分支 HEAD |
| <code>dsh-genui</code> | <code>dsh-genui@latest</code> | 公网 | ✅ |  |
| <code>dsh-m</code> | <code>dsh-m@latest</code><br><sub>registry: https://npm.huya.com/</sub> | 内网 | ✅ | 公司 registry 上的 latest（0.12.24），不在 npmjs |
| <code>dsh-ops</code> | <code>dsh-ops@latest</code> | 公网 | ✅ |  |
| <code>dsh-plugin</code> | <code>dsh-plugin@latest</code> | 公网 | ✅ |  |
| <code>dsh-sidenote</code> | <code>dsh-sidenote@latest</code> | 公网 | ✅ |  |
| <code>dshmarket</code> | <code>dshmarket@latest</code> | 公网 | ✅ |  |
| <code>huashu-design</code> | <code>github:alchaincyf/huashu-design</code> | 公网 | ✅ | GitHub 源码直装 |

## 四、内网插件

| 插件 | host | 说明 |
|------|------|------|
| <code>dsh-digit-human</code> | git.huya.info | 公司 GitLab 仓库，装默认分支 HEAD |
| <code>dsh-m</code> | npm.huya.com | 公司 registry 上的 latest（0.12.24），不在 npmjs |

公网设备上这些 host 不可达属**预期行为**，不算失败：跳过、在报告里单列，并提示用户「该插件需要公司网络，稍后在内网设备上补装」。

## 五、更新与卸载

- 全量刷新到 latest：对清单里每个包重跑第 4 步的安装动作（已装的也重装）
- 单条更新：`dsh plugin add <name>@latest`
- 卸载：`dsh plugin remove <name>`，并从 `dsh.profile.bundles` 删掉对应行，然后重启

## 六、排障

| 症状 | 常见原因 | 处理 |
|------|---------|------|
| 装完插件页看不到 | 包名没进 `dsh.profile.bundles` | 补进 bundles 列表后重启 |
| `dsh plugin add` 报 404 | 该包只在私有 registry 上 | 用条目里的 `registry` 追加 `--registry` |
| 安装卡住 / 超时 | 内网 host 不可达 | 按第四节跳过该组 |
| peer 依赖冲突 | 插件与当前 DSH 版本不兼容 | 升级 DSH 或跳过该插件，并在报告里记录 |

## 七、刷新本清单

在导出设备上执行：

~~~bash
node scripts/export-dsh-plugins.mjs                  # 刷新版本与启用状态，新装插件自动追加
node scripts/export-dsh-plugins.mjs --prune <name>   # 显式删除某个条目
node scripts/export-dsh-plugins.mjs --prune-missing  # 删除本机已卸载的全部条目
~~~

脚本只覆盖 `lastVerified` 与 `enabledHint`，其余字段（`title` / `note` / `install` / `network` / `host`）原样保留。

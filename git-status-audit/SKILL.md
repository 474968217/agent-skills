---
name: git-status-audit
description: 只读审计一个或多个 Git 仓库及其全部 worktree 的改动与同步状态——识别相关改动、区分未提交内容、定位提交所在分支、核对推送情况、判断是否位于主干分支。不改变仓库任何状态。当用户要求"检查/梳理 git 状态""确认改动有没有提交/推送""看一下 worktree 情况""确认是否回到主干分支""盘点这次任务改了哪些仓库"时使用。
---

# Git 状态审计（多仓库 + 多工作树，只读）

## 1. 目的
对一个改动集合（下称 **scope**）在任意数量的 Git 仓库、任意数量的工作树（worktree）中，产出可核实的改动与同步状态报告，并把需要人决策的事项交回用户。

## 2. 输入约定

| 项 | 必填 | 说明 | 缺省行为 |
|---|---|---|---|
| `scope` | 否 | 界定"哪些改动算本次关注范围"：任务描述、需求单、文件路径列表、提交范围、时间窗口 | 缺失时降级为**全量快照**：报告中显式标注"未限定 scope，以下为仓库当前完整状态" |
| `repos` | 否 | 仓库根目录列表 | 缺失时按第 3 节自行发现 |
| `trunk` | 否 | 各仓库的主干分支名 | 缺失时按第 7 节依仓库约定推断；推断不出则标注"无法确认"，不猜 |
| `remotes` | 否 | 期望推送到的远程 | 缺失时读取 `git remote -v` 实际配置 |
| `depth` | 否 | 提交回溯条数 / 时间范围 | 默认近 20 条 + 分支 tip 检查 |

## 3. 仓库发现（未显式给 `repos` 时）
1. `pwd`、`git rev-parse --show-toplevel`、`git rev-parse --git-dir`、`git rev-parse --git-common-dir` —— 先确认自己站在哪个仓库的哪个工作树里。
2. 从当前目录向上查找仓库根；对候选目录逐个验证是否为 Git 仓库（`.git` 目录 或 `.git` 文件）。
3. 纳入子模块与嵌套仓库：`.gitmodules`、内含独立 `.git` 的子目录。
4. monorepo / 多服务工作区：以"是否存在独立 `.git`"为唯一判定标准，不以目录名猜测。
5. 输出最终纳入清单 + 被排除目录及排除理由。

## 4. 硬性约束（只读）
允许：`status`、`log`、`diff`、`show`、`branch`、`for-each-ref`、`rev-parse`、`rev-list`、`remote -v`、`config --get`、`worktree list`、`submodule status`、`ls-files`、`stash list`。

禁止：`commit`、`push`、`add`、`restore`、`checkout`、`switch`、`merge`、`rebase`、`reset`、`stash`、`tag`、`clean`、`rm`、`mv`、`fetch --prune`、`worktree add/remove/prune`、`submodule update`。

- 任何"建议的修复命令"只能写进报告供用户执行，不得代为运行。
- 命令失败不等于"没有改动"：必须区分「检索成功但无结果」「命令报错」「权限/认证失败」，三者报告口径不同。

## 5. 检查项

### C1 范围与归属
- `git -C <path> status --porcelain=v1 -uall`
- `git -C <path> diff --stat` / `git -C <path> diff --cached --stat`
- `git -C <path> log --oneline --decorate -n <depth>`，必要时 `-- <path>...` 过滤
- 判定每条改动是否属于 scope，并给出判定依据（路径相关性 / 提交信息 / 作者 / 时间 / 与需求描述的对应关系）
- 依据不足 → 标注"归属无法确认"并写明缺哪类信息

### C2 工作树【核心】
对每个仓库：
- `git -C <path> worktree list --porcelain`：路径、HEAD、分支或 detached、bare、locked、prunable

对**每个工作树路径单独**执行：
- `rev-parse --abbrev-ref HEAD` + `rev-parse HEAD`
- `status --porcelain=v1 -uall --branch`（ahead/behind + 脏文件）
- `stash list`
- 是否 detached HEAD
- 是否有进行中的操作：`MERGE_HEAD`、`rebase-merge`、`rebase-apply`、`CHERRY_PICK_HEAD`、`BISECT_LOG`

附加判定：
- **分支占用**：主干分支是否被另一个工作树检出？必须写出占用它的工作树路径（只报告，不释放）——这是"回不到主干"的首要原因。
- **残留**：列表里存在但目录已消失的 prunable worktree、`.git/worktrees/` 下的孤儿条目，只报告。
- **一致性**：多个工作树是否停在同名分支的不同提交；同一文件是否在多个工作树中被分别改动（重复改动 / 后续冲突风险）。
- **归属**：非本 scope 的工作树标为"疑似其他用途"，不展开细节，除非与 scope 分支冲突。
- **子模块**：是否已初始化、指针是否有未提交改动，只报告。

### C3 未提交状态
按「仓库 × 工作树」三分：已暂存 / 未暂存 / 未跟踪（含被 `.gitignore` 命中但疑似需要提交的路径，可另注）。

### C4 提交落点
- 哪些仓库、哪些本地分支已包含 scope 改动
- 每条提交：短 hash、标题、作者、时间、是否为分支 tip
- 提交与 scope 的对应关系

### C5 推送状态
逐分支：
- `rev-parse --abbrev-ref --symbolic-full-name @{u}` → 无上游则明确写"无上游分支"
- `rev-list --left-right --count @{u}...HEAD` → ahead/behind
- `remote -v`、`branch -vv` → 已推到哪些 remote、哪些远程分支（多 remote 分别列出）
- 未推送提交：列出 commit 与数量；可核实时说明原因（无 upstream / remote 缺失 / 分支名不匹配）

### C6 主干回归
- 依 `trunk` 输入，或依仓库约定（`CONTRIBUTING`、`README`、分支命名、既有上下文）判定主干分支
- 判断不出 → 写"主干分支无法确认"，**不猜**
- 逐工作树判断当前分支是否为主干；否则给出与主干的领先/落后
- 已在主干但主干被 scope 污染（脏文件或本地提交）→ 单独标红

## 6. 输出模板

**① 范围**：仓库清单 + 每个仓库一句话主要改动
**② 状态矩阵**

| 仓库 | 工作树路径 | 当前分支 | HEAD | 未提交 | detached | 占用主干 | 备注 |
|---|---|---|---|---|---|---|---|

**③ 已提交**：仓库 / 分支 / 提交列表
**④ 已推送**：remote / 远程分支 / 未推送提交
**⑤ 未提交明细**：按归属分组（scope 内 / scope 外 / 归属不明）
**⑥ 未回主干**：位置 + 原因（含分支被占用）
**⑦ 无法确认**：事项 + 原因（命令失败 / 权限 / 缺上下文）
**⑧ 待决策**：列表化提问，等待指示

## 7. 常见坑
- 只看主工作树 → 漏掉链接工作树里的改动和提交。
- `git status` 在链接工作树里反映的是**该工作树**的 HEAD 与索引，不能代表仓库其他工作树。
- 主干分支被别的 worktree 占着时 `checkout` 会失败，别把它误报成"尚未合并/未回主干"。
- 同一分支在多个工作树中"提交不同"通常是残留旧工作树，不是分叉。
- 仓库可能配置了多个 remote，`origin` 未必是唯一目标。
- 子目录里的 `.git` 文件（submodule / worktree）不能用"没看到 `.git` 目录"判定为非仓库。
- 已存在的 prunable 条目会让"工作树数量"与"实际目录"不一致，报告时两者都要给。

## 8. 结束条件
- 纳入范围的仓库全部覆盖，每个工作树单独检查完毕。
- 存在未提交 / 未推送 / 未回主干 / 工作树冲突或残留 → 逐条询问处理意见，不自行处置。
- 全部正常 → 简短报告"检查通过"，附覆盖范围与关键命令依据。
- 用户明确指示前，不执行任何改变仓库状态的操作。

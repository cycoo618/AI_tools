# AGENTS.md

本文件是 AI_tools 工具箱的项目规则，Claude Code 与 Codex 共用（`CLAUDE.md` 只有一行 `@AGENTS.md`）。
全局规则见 `personal-os/core/AGENTS.md`，这里只写本仓库特有的约定。

## 这是什么

自用小工具的集合，**一个子目录一个工具**。适合放进来的：几个文件、没有自己的依赖/部署流水线、偶尔改改的小东西。

工具长大了（要自己的依赖、构建、部署、长期迭代）就「毕业」：挪到 `GitHub/` 下单独开 repo，并在 `README.md` 的表格里把那一行改成指向新仓库。

## ⚠️ 公开仓库

本仓库在 GitHub 上是 **public**。任何文件（代码、README、PROJECT.md、提交信息）都不得出现：
真实金额、账户、住址、证件号、密钥 / token、雇主内部信息。示例数据一律用中性的假数字。
需要用户自己的数据时，做成运行时输入（localStorage、本地配置文件并加进 `.gitignore`）。

## 目录约定

```
AI_tools/
├── AGENTS.md / CLAUDE.md   ← 本文件：工具箱通用规则
├── PROJECT.md              ← 工具箱整体状态 + 跨工具的 Backlog
├── README.md               ← 工具清单表格（新增工具时加一行）
└── <工具名>/
    ├── README.md           ← 用户看的：是什么、怎么用
    ├── PROJECT.md          ← 这个工具的进度 / Backlog / 决策（/catchup、/log 读写它）
    └── AGENTS.md           ← 可选：只有这个工具有特殊规则时才建
```

- 新工具用脚手架创建：`personal-os/scripts/new-project.sh --tool <工具名>`
- 在某个工具上干活时，**工作目录选那个子目录**（如 `AI_tools/rsu-countdown`）；
  Claude Code 与 Codex 都会向上读到本文件。
- 本地预览配置统一写在根目录 `.claude/launch.json`，每个工具一个 configuration，端口不要撞。

## 提交

- 提交信息以工具名开头，如 `rsu-countdown: add accrual window`；改的是工具箱本身就用 `toolbox:`。
- 按改动挑文件加入暂存区，不要 `git add -A`。

## 出点子

- 推荐自制某个工具 / 游戏之前，先单独搜一次这个点子有没有成品，把查到的同类和差异一起给用户；没查过的不作首推。
- 列出的限制（硬件损耗、平台能力等）要逐条拿来检验首推项。折叠屏玩法优先「折好就不动」，不做需要反复开合的。
- 限时、要盯手上操作的玩法里，不放需要读的剧情或对话；想让人读，就让读到的内容影响怎么玩，并留出不计时的时间。
- 游戏里的对话要让玩家也开口、并且被接话；说话时不能占着做事的手。先写一个来回的样稿给用户看，再写全量台词。

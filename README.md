# Neon Forge

A terminal-first [Herdr](https://herdr.dev/) layout for working across agents, shells and code reviews. Scan the workspace tree, switch between Tile, Master and Focus, then inspect a syntax-highlighted Git diff without leaving the window.

![Neon Forge with a search task, contract tests and a development server](preview.png)

顶部标签栏会保留当前 Space 的标签, 并按访问顺序追加其他 Space 的标签. 点击标签回到原分屏, 横向滚动查看更多. 点击顶部 × 只隐藏标签, 终端和 Agent 继续运行. 在侧栏点击对应标签或分屏即可恢复. 切换布局或重新加载后会重新建立标签列表.

The preview shows the earlier toolbar and uses fictional tasks and terminal output in a native Herdr demo window. Your own spaces, tabs and attached panes supply the live data. No demo projects, agents or servers are installed.

## Install

Tested for layout loading on macOS with Herdr 0.1.21. Review [the recipe](RECIPE.md) and the mod before installing. From the extracted package root, use the following commands with Herdr running. They stop if either destination exists. For a custom Herdr home, export HERDR_APP_HOME first.

```sh
(
  set -eu
  dest="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
  test -d "$dest/layouts" && test -d "$dest/mods" || { echo "Check your Herdr home"; exit 1; }
  for target in "$dest/layouts/neon-forge.json" "$dest/mods/neon-forge"; do
    if [ -e "$target" ] || [ -L "$target" ]; then echo "Already exists: $target"; exit 1; fi
  done
  herdr-app check "$PWD/mods/neon-forge"
  cp -R mods/neon-forge "$dest/mods/"
  cp layouts/neon-forge.json "$dest/layouts/"
  herdr-app do layout.switch '{"name":"neon-forge"}'
  herdr-app status
)
```

Use Ctrl+Shift+L to cycle back to your previous layout. After switching away, remove only the two copied items to uninstall.

## Controls and access

- 展开 Space 查看终端分支. 紫色 WT 表示其中有本机 Git 已核实的关联工作树. 多个工作目录合并显示数量, 悬停查看路径和分支. 本机首次发现带分支的终端目录时使用只读 Git 查询, 远程只使用 Herdr 返回的信息.

- 点击品牌名称切换侧栏. 使用侧栏的 + 新建 Space, 使用顶部的 + 新建标签. 可先用 Herdr 分屏快捷键添加窗格, 再调整布局.
- Tile and Master temporarily park and reattach local terminals. Keep the tab active until the operation finishes. Focus toggles zoom. Recover appears if a reattachment is pending.
- Diff → Refresh files invokes local Git on demand. Choose a path to compare tracked changes under the focused directory with HEAD. Back returns to terminals.
- The mod makes no network requests, reads no transcripts and installs no keybindings. It uses Herdr's session metadata and Git output. Git runs with your local environment. Use trusted repositories.
- 本机终端带有 `agent` 和 `task` 标签时, 侧栏按 Space 或任务分组. `channel` 可选, 缺省时显示目录名. 点击可进入原终端. 未挂接且没有明确 Space 的终端会在当前本机 Space 打开.
- 未挂接的独立 Codex, Claude 和 Pi 交互终端在下一次扫描后显示 Attach. 优先保留明确的本机 Space, 否则按前台工作目录匹配. Active 保留匹配的 Space. 点击时再次核对进程身份, 打开原终端. 无需安装 Workbench.
- Active 显示当前 Space, 正在执行或待处理的 Space 和本次加载后 24 小时内访问过的 Space. All 恢复全部. 切换不关闭终端, 无明确归属的任务单独列出. 使用 + 新建 Space.
- 每 15 秒通过 `hc get` 和 `ps` 核对已标记任务的进程树. 有本机 Space 目录或已标记任务时, 使用 `lsof` 检查 TCP 监听. 其他本机监听进程按最长匹配的 Space 目录只读展示, 不接管进程. 同目录匹配多个 Space 时不归组. 端口仅代表正在监听. TTY 表示终端, Unknown 表示检查失败, 悬停可查看原因.

Syntax highlighting uses PrismJS 1.30.0. The MIT notice is preserved in [prism.js](mods/neon-forge/prism.js).

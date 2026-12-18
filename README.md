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

- Click the brand to toggle the tree. Use + Space and + Tab to open native sessions. Use Herdr's split shortcuts to make panes before arranging them.
- Tile and Master temporarily park and reattach local terminals. Keep the tab active until the operation finishes. Focus toggles zoom. Recover appears if a reattachment is pending.
- Diff → Refresh files invokes local Git on demand. Choose a path to compare tracked changes under the focused directory with HEAD. Back returns to terminals.
- The mod makes no network requests, reads no transcripts and installs no keybindings. It uses Herdr's session metadata and Git output. Git runs with your local environment. Use trusted repositories.
- 本机终端带有 `agent` 和 `task` 标签时, 侧栏按 Space 或任务分组. `channel` 可选, 缺省时显示目录名. 点击可进入原终端. 未挂接且没有明确 Space 的终端会在当前本机 Space 打开.
- 存在任务终端时, 侧栏每 15 秒用 `hc get`, `ps` 和 `lsof` 核对进程身份和 TCP 监听端口. TTY 表示终端, Unknown 表示检查失败, 悬停可查看原因. 不管理服务启停.

Syntax highlighting uses PrismJS 1.30.0. The MIT notice is preserved in [prism.js](mods/neon-forge/prism.js).

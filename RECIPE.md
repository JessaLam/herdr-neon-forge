# Neon Forge

A compact workspace tree sits beside a bank of live terminals. Cyan identifies the focused pane and active space. Violet marks tabs in the tree. A two-column review surface shares the terminal area.

![Neon Forge](preview.png)

## What you see

A 42 px draggable bar reserves 86 px on the left for window controls. The brand, scrollable cross-space tabs, creation and layout actions and Diff run left to right. The 270 px sidebar contains 40 px space rows, 29 px tab rows and 32 px pane rows. The remaining area has 30 px pane headers, 5 px gaps and square one-pixel borders. The review surface has a 40 px toolbar and paired 22 px rows.

Use 13 px Menlo for chrome, 11 px status labels and 12 px patch text. Keep the terminal font chosen by the user. Set the layout font size to 14. Use near-black #060910 and #080610, borders #393052, foreground #f4f7ff, active row #19183d and cyan #00ffff. Deleted lines use #300f24 and additions #0e2418.

## How it behaves

展开 Space 后在标题下方显示 20 px 的分支行. 本机使用 git rev-parse 核对工作树根目录和 Git 公共目录, 同一工作树的多个终端合并显示分支. 仅对已核实有关联工作树的 Space 使用紫色 WT. 悬停查看各目录和分支, 折叠时隐藏摘要. 远程目录不调用本机 Git.

Status dots use green #39ff14 for Working, amber #ffb454 for Needs you, blue #7aa2ff for Done and lavender #aba9cc for Idle. The space marker follows Herdr's aggregate status. Plain terminals have a prompt marker. Hover brightens rows. Click a space to select it, click the active space to fold or expand it, and click a tab or pane to navigate. The brand toggles the tree. Scroll long trees and patches vertically.

Tile alternates split directions. Master keeps the first pane on the left and stacks the rest on the right. Focus zooms the focused pane and Restore reverses zoom. Recover reattaches missing terminals after an interrupted operation. Diff opens a snapshot viewer. Refresh files lists paths, clicking a path reads its patch and Back shows the terminals. Existing Herdr keybindings remain in effect. Ctrl+Shift+L cycles layouts.

## Built from

Use the graphite theme with inline colors. The root column contains tabs and a body row. Body contains sidebar and the view stack, with main first and diff second. Main displays the active tab with a custom pane header. All four block roles use the neon-forge mod with part set to bar, sidebar, header or diff. The host supplies pane identity for headers. No shipped mod or additional artwork is required.

Use gpui-kit and gpui-base flex views. Read spaces, panes, focused, props, settings and theme. Use shared and setShared to restore a hidden active tab from the sidebar. Use run with space.new, space.select, tab.new, tab.select, layout.select, layout.toggle, pane.focus, pane.zoom, pane.rename, terminal.park and terminal.keep. Use notify for failures. Use terminals and hc get for tagged local tasks. Use ps and lsof to match listeners to descendants of the terminal process. Use exec for local git diff, then pair old and new lines, highlight each side with bundled PrismJS and wrap them together.

## Watch out

Use local terminal panes for rearrangement. Parking changes pane identities and may reset pane sizes. Stay on the same tab. Pending recovery lives in memory. Avoid switching layouts during a rearrangement. Agent status depends on the program reporting it. The tree groups attached panes by tab and does not infer agent parentage. Use a wide window for the fixed toolbar. Hide the sidebar for more room.

Git needs a committed HEAD. Untracked files are excluded. Binary and mode-only changes have no text view. Patches above 90,000 characters are rejected. The Git timeout is eight seconds. Refresh after changing folders. There is no background scan. The viewer has no staging or commit actions.

## Done when

1. Check the mod, switch to Neon Forge and verify Herdr reports no layout errors.
2. Create two tabs, visit a tab in another space through the tree and return using the top bar. Click × to hide a tab without closing its terminal. Select the pane in the sidebar to restore the tab. Repeat for the last visible tab and check for duplicates.
3. Split a local tab into three terminals. Choose Master, Tile, Focus and Restore. Confirm all three terminal processes remain available.
4. Change a tracked source file, refresh Diff and select its path. Confirm deleted and added lines appear in separate columns and Back returns to the tab.
5. 对照带 agent 和 task 标签的本机终端, 验证有无 channel 时均能显示. 确认端口与进程树一致, 打开已有终端后侧栏只保留一行.
   对未挂接的独立交互 Agent, 检查 Active 下的前台目录归属和 Attach 入口. 前台进程变更后应拒绝接管, 已有面板时直接定位.
6. Switch to the prior layout and verify its own configuration is untouched.
7. 在 Active 和 All 间切换, 核对当前 Space, 已访问的 Space 和会话焦点. 折叠状态应保留.
8. 对照本机 TCP 监听进程及其工作目录. 验证已归属任务的端口不重复出现, 目录冲突时不关联外部监听, 远端 Space 不显示本机端口.

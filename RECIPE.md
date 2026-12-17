# Neon Forge

A compact workspace tree sits beside a bank of live terminals. Cyan identifies the focused pane and active space. Pink and violet separate workspace signals from tab numbers. A two-column review surface shares the terminal area.

![Neon Forge](preview.png)

## What you see

A 42 px draggable bar reserves 86 px on the left for window controls. The brand, branch or space name, creation and layout actions and Diff run left to right. The 270 px sidebar contains 40 px space rows, 29 px tab rows and 32 px pane rows. The remaining area has 30 px pane headers, 5 px gaps and square one-pixel borders. The review surface has a 40 px toolbar and paired 22 px rows.

Use 13 px Menlo for chrome, 11 px status labels and 12 px patch text. Keep the terminal font chosen by the user. Set the layout font size to 14. Use near-black #060910 and #080610, borders #393052, foreground #f4f7ff, active row #19183d and cyan #00ffff. Deleted lines use #300f24 and additions #0e2418.

## How it behaves

Working is green #39ff14 with an asterisk, Needs you is amber #ffb454 with an exclamation mark, Done is blue #7aa2ff with a plus and Idle is lavender #aba9cc with a tilde. The space marker follows Herdr's aggregate status. Plain terminals have a prompt marker. Hover brightens rows. Click a space to select it, click the active space to fold or expand it, and click a tab or pane to navigate. The brand toggles the tree. Scroll long trees and patches vertically.

Tile alternates split directions. Master keeps the first pane on the left and stacks the rest on the right. Focus zooms the focused pane and Restore reverses zoom. Recover reattaches missing terminals after an interrupted operation. Diff opens a snapshot viewer. Refresh files lists paths, clicking a path reads its patch and Back shows the terminals. Existing Herdr keybindings remain in effect. Ctrl+Shift+L cycles layouts.

## Built from

Use the graphite theme with inline colors. The root column contains tabs and a body row. Body contains sidebar and the view stack, with main first and diff second. Main displays the active tab with a custom pane header. All four block roles use the neon-forge mod with part set to bar, sidebar, header or diff. The host supplies pane identity for headers. No shipped mod or additional artwork is required.

Use gpui-kit and gpui-base flex views. Read spaces, panes, focused, props, settings and theme. Use run with space.new, space.select, tab.new, tab.select, layout.select, layout.toggle, pane.focus, pane.zoom, pane.rename, terminal.park and terminal.keep. Use notify for failures. Use exec for local git diff, then pair old and new lines, highlight each side with bundled PrismJS and wrap them together.

## Watch out

Use local terminal panes for rearrangement. Parking changes pane identities and may reset pane sizes. Stay on the same tab. Pending recovery lives in memory. Avoid switching layouts during a rearrangement. Agent status depends on the program reporting it. The tree groups attached panes by tab and does not infer agent parentage. Use a wide window for the fixed toolbar. Hide the sidebar for more room.

Git needs a committed HEAD. Untracked files are excluded. Binary and mode-only changes have no text view. Patches above 90,000 characters are rejected. The Git timeout is eight seconds. Refresh after changing folders. There is no background scan. The viewer has no staging or commit actions.

## Done when

1. Check the mod, switch to Neon Forge and verify Herdr reports no layout errors.
2. Create two tabs, select each through the tree and toggle the sidebar twice.
3. Split a local tab into three terminals. Choose Master, Tile, Focus and Restore. Confirm all three terminal processes remain available.
4. Change a tracked source file, refresh Diff and select its path. Confirm deleted and added lines appear in separate columns and Back returns to the tab.
5. Switch to the prior layout and verify its own configuration is untouched.

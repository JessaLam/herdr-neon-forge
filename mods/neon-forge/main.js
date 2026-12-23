import { View, div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, terminals, hc, focused, props, run, notify, exec, settings, theme, shared, setShared } from "herdr";
import { highlightPairs } from "./syntax.js";
import { tagged, sameTask, taskGroups, listening, activeSpaces, directoryPorts, interactiveAgent } from "./tasks.js";

const cyan="#00ffff", pink="#ff399d", violet="#c180ff", white="#f4f7ff", dim="#aba9cc";
const ink={working:"#39ff14",blocked:"#ffb454",done:"#7aa2ff",idle:dim};
const label={working:"Working",blocked:"Needs you",done:"Done",idle:"Idle"};
// 每个 Space 都有自己的活动标签. 只把当前 Space 的选中项标记为全局焦点.
function globalTabs(all, order, known, hiddenActive) {
  const tabs = new Map();
  for (const s of all) for (const tab of s.tabs) {
    tabs.set(tab.id, { ...tab, owner: s.id, active: s.active && tab.active });
  }
  const ids = new Set(order.filter(id => tabs.has(id)));
  for (const tab of tabs.values()) {
    if (tab.active && tab.id === hiddenActive) continue;
    if (tab.active || (known ? !known.has(tab.id) : all.some(s => s.active && s.id === tab.owner))) ids.add(tab.id);
  }
  return { shown: Array.from(ids, id => tabs.get(id)), known: new Set(tabs.keys()) };
}
const select=child=>run("layout.select",{stack:"view",child});
const hiddenKey="neon-forge.hidden-active-tab";
function revealTab(id) {
  if(shared(hiddenKey)===id)setShared(hiddenKey,null);
  select("main");
  run("tab.select",{id});
}
const txt=(value,color)=>div().flex_none().text_color(color).child(value);
const name=(value,color)=>div().flex_1().min_w(0).truncate().text_color(color).child(value);
const base=el=>el.size_full().font_family("Menlo").text_size(13).text_color(white).bg("#080610");
const button=(id,title,fn,color=dim)=>h_flex().id(id).flex_none().px(9).h(28).items_center()
  .role("button").accessibility_label(title).cursor_pointer().text_color(color)
  .hover(s=>s.bg("#241442").text_color(cyan)).on_mouse_down("left",(_,cx)=>cx.stop_propagation())
  .on_click((_,cx)=>fn(cx)).child(title);

// 依次切分已有终端. 平铺时沿两个方向交替二分, 主从布局只纵向切分右侧.
function splitPlan(items, mode) {
  const steps = [];
  function divide(list, axis) {
    if (list.length < 2) return;
    const mid = Math.ceil(list.length / 2);
    steps.push([list[0], list[mid], axis]);
    const next = mode === "master" || axis === "right" ? "down" : "right";
    divide(list.slice(0, mid), next);
    divide(list.slice(mid), next);
  }
  if (mode === "master") {
    steps.push([items[0], items[1], "right"]);
    divide(items.slice(1), "down");
  } else divide(items, "right");
  return steps;
}
const paneKey=list=>list.map(p=>p.pane).join("|");
const modeWarning=body=>notify({title:"Pane layout",body,level:"warning"});
const rowHeight=size=>Math.ceil(size*1.8);
const wideGlyph = /[\p{Ideographic}\p{Emoji_Presentation}\p{Extended_Pictographic}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]/gu;

// Keep room for spacing marks and give wide glyphs at least two columns.
function displayColumns(text) {
  let columns = text.length;
  for (const glyph of text.match(wideGlyph) ?? []) {
    if (glyph.length === 1) columns++;
  }
  return columns;
}

// Text draws a tab as nothing: pad each to the next 4-column stop.
const untab = (text) => text.replace(/[^\t]*\t/g, (s) => s.slice(0, -1).padEnd((s.length - 1) - (s.length - 1) % 4 + 4));

// Numbers each diff line once, so a frame only draws the rows on screen.
const diffTones = {
  context: {line:"#090d16", gutter:"#060910", number:"#9e9aba"},
  empty:   {line:"#060910", gutter:"#060910", number:"#9e9aba"},
  "-":     {line:"#300f24", gutter:"#49132d", number:"#ff6686"},
  "+":     {line:"#0e2418", gutter:"#14361b", number:"#73ff57"},
};

function diffRows(lines) {
  let old = 0, next = 0;
  return lines.map((line) => {
    const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (match) { old = +match[1]; next = +match[2]; return { kind: "@", text: line }; }
    const kind = line[0];
    if (kind === "-") return { kind, number: old++, text: untab(line.slice(1)) || " " };
    if (kind === "+") return { kind, number: next++, text: untab(line.slice(1)) || " " };
    if (kind === " ") return { kind, oldNumber: old++, number: next++, text: untab(line.slice(1)) || " " };
    return { kind: "", text: line };
  });
}

function pairRows(rows) {
  const pairs = [], removed = [], added = [];
  function flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++)
      pairs.push({left: removed[i], right: added[i]});
    removed.length = added.length = 0;
  }
  let previous;
  for (const row of rows) {
    if (row.kind === "-") removed.push(row);
    else if (row.kind === "+") added.push(row);
    else if (row.text.startsWith("\\") && previous?.number != null) previous.text += "  " + row.text;
    else {
      flush();
      if (row.kind === " ") pairs.push({left: {...row, number:row.oldNumber}, right:row});
      else pairs.push({title:row.text});
    }
    previous = row;
  }
  flush();
  return pairs;
}

function wrapCell(cell, limit) {
  if (!cell) return [];
  if (cell.text.length * 2 <= limit) return [cell];
  const parts = [];
  let text = "", width = 0;
  for (const glyph of cell.text) {
    const n = glyph < "\u0080" ? 1 : displayColumns(glyph);
    if (width + n > limit) {
      parts.push({kind:cell.kind, number:parts.length ? undefined : cell.number, text});
      text = "";
      width = 0;
    }
    text += glyph;
    width += n;
  }
  parts.push({kind:cell.kind, number:parts.length ? undefined : cell.number, text});
  if (cell.spans && parts.length===1) return [cell];
  if (cell.spans) {
    let index=0, offset=0;
    for (const part of parts) {
      part.spans=[];
      let remaining=part.text.length;
      while (remaining>0) {
        const span=cell.spans[index];
        const text=span.text.slice(offset,offset+remaining);
        part.spans.push({text,color:span.color});
        remaining-=text.length;
        offset+=text.length;
        if (offset===span.text.length) { index++; offset=0; }
      }
    }
  }
  return parts;
}

// 两侧共用一个虚拟列表, 长行折行后补齐较短的一侧.
function visualRows(pairs, limit) {
  const result = [];
  for (const pair of pairs) {
    if (pair.title != null) { result.push(pair); continue; }
    const left = wrapCell(pair.left, limit), right = wrapCell(pair.right, limit);
    for (let i = 0; i < Math.max(left.length, right.length); i++)
      result.push({left:left[i], right:right[i]});
  }
  return result;
}
function branchSummary(space,rows,roots){
  const entries=new Map();
  for(const {cwd,branch} of rows){
    if(!branch)continue;
    const git=!space.machine&&roots?.get(cwd);
    const path=git?.root||cwd||"";
    entries.set(JSON.stringify([path,branch]),{path,branch,linked:git?.linked,error:git?.error});
  }
  if(!entries.size&&space.branch)entries.set("",{path:"",branch:space.branch});
  const items=[...entries.values()];
  if(!items.length)return null;
  const verified=items.every(item=>item.linked!=null);
  const count=new Set(items.map(item=>item.path)).size;
  const label=items.length===1?items[0].branch:
    verified&&count===items.length?count+" worktrees":items.length+" branch entries";
  return {label,linked:items.some(item=>item.linked),
    tooltip:items.map(item=>[item.linked?"WT":"",item.path,item.branch,item.error].filter(Boolean).join("  ")).join("\n")};
}

export default class Forge extends View {
  init(_props,cx){
    this.modes=new Map();
    this.detached=new Map();
    this.fold=new Set();
    this.order=[];
    this.tabScroll=ScrollHandle.new();
    this.width=900;
    this.request=0;
    this.listeners=new Map();
    this.agentSnapshots=new Map();
    this.external=new Map();
    this.visits=new Map();
    if(props()?.part==="sidebar"){
      this.roots=new Map();
      this.scopeFocus=cx.focus_handle();
      const remember=cx=>{
        const current=spaces().find(s=>s.active)?.id;
        if(this.lastSpace===current)return;
        if(this.lastSpace)this.visits.set(this.lastSpace,Date.now());
        this.lastSpace=current;
        cx.notify();
      };
      remember(cx);
      cx.timer.every(1000,remember);
      this.refreshRoots(cx);
      cx.timer.every(5000,cx=>this.refreshRoots(cx));
      this.refreshPorts(cx);
      cx.timer.every(15000,cx=>this.refreshPorts(cx));
    }
  }

  arrange(mode, cx, restore = null) {
    if (this.arranging) return;
    if (spaces().find(s=>s.active)?.machine) return modeWarning("Local panes only.");
    const f = focused();
    if (!f?.pane || f.shown) return modeWarning("Focus a pane first.");
    const tab = f.tab;
    const current = () => panes().filter(p => p.tab === tab);
    const list = current();
    if (!restore && list.length < 2) return modeWarning("Split a pane first (Cmd+D).");
    const zoom = list.find(p => p.zoomed);

    if (mode === "focus") {
      run("pane.zoom", { pane: zoom?.pane ?? f.pane });

      return;
    }
    if (!restore && list.some(p => !p.terminal || p.terminal.includes("/"))) return modeWarning("Tile and Master require local terminal panes.");
    const saved = this.modes.get(tab);
    if (saved?.mode === mode && saved.key === paneKey(list)) {
      if (zoom) run("pane.zoom", {pane: zoom.pane});

      return;
    }
    const attached = p => panes().find(a => a.terminal === p.terminal);
    const checkTab = () => {
      if (focused()?.tab !== tab) throw Error("Active tab changed.");
    };
    this.arranging = true;
    this.modes.delete(tab);
    cx.spawn(async cx => {
      // Core 异步确认 keep 和 park. 仅在本次切换中等待对应的分屏出现或消失.
      const wait = async (test, message) => {
        for (let i = 0; i < 80; i++) {
          await cx.sleep(25);
          if (test()) return;
        }
        throw Error(message);
      };
      const focus = async p => {
        checkTab();
        const target = attached(p);
        if (target?.tab !== tab) throw Error("Missing pane " + p.terminal);
        if (focused()?.pane === target.pane) return;
        run("pane.focus", {pane:target.pane});
        await wait(() => focused()?.pane === target.pane, "Cannot focus " + p.terminal);
      };
      const attach = async (base, p, place) => {
        await focus(base);
        checkTab();
        if (attached(p)) throw Error("Already attached: " + p.terminal);
        run("terminal.keep", {terminal:p.terminal, place});
        await wait(() => attached(p)?.tab === tab, "Cannot attach " + p.terminal);
        if (p.name && attached(p).name !== p.name) run("pane.rename", {pane:attached(p).pane, name:p.name});
      };
      const parked = restore ?? [];
      try {
        if (restore) {
          this.detached.delete(tab);
          for (const p of restore) if (!attached(p)) await attach(list[0], p, "right");
          await focus(list.find(p => p.pane === f.pane) ?? list[0]);
          return;
        }
        if (zoom) {
          run("pane.zoom", {pane:zoom.pane});
          await wait(() => !current().some(p => p.zoomed), "Cannot restore split panes.");
        }
        await focus(list[0]);
        for (const p of list.slice(1).reverse()) {
          checkTab();
          if (attached(p)?.pane !== p.pane) throw Error("Pane changed: " + p.terminal);
          run("terminal.park", {terminal:p.terminal});
          parked.push(p);
          await wait(() => !attached(p), "Cannot detach " + p.terminal);
        }
        for (const step of splitPlan(list, mode)) await attach(...step);
        await focus(list.find(p => p.pane === f.pane) ?? list[0]);
        this.modes.set(tab, {mode, key:paneKey(current())});

      } catch (error) {
        if (focused()?.tab !== tab) {
          const missing = parked.filter(p => !attached(p));
          if (missing.length) this.detached.set(tab, missing);
          return;
        }
        const errors = [String(error.message || error)];
        for (const p of parked.reverse()) {
          if (attached(p)) continue;
          try {
            if (focused()?.tab === tab) await attach(list[0], p, "right");
            else this.detached.set(tab, parked.filter(item => !attached(item)));
          } catch (e) { this.detached.set(tab,parked.filter(item=>!attached(item))); errors.push(String(e.message || e)); }
        }
        modeWarning(errors.join(" / "));
      } finally {
        this.arranging = false;
        cx.notify();
      }
    });
  }
  gutter(){return 43;}
  diffRow({ title, left, right }, t, size) {
    const height = rowHeight(size);
    if (title != null) return div().w_full().px(12).h(height).flex_none().truncate()
      .bg("#19183d").text_color(t.accent).child(title);
    const cell = row => {
      const tone = row ? diffTones[row.kind] ?? diffTones.context : diffTones.empty;
      return h_flex().flex_1().min_w(0).h(height).items_center().pr(6).gap(6).overflow_hidden()
        .bg(tone.line).text_color(t.foreground)
        .child(h_flex().w(this.gutter(size)+6).h_full().flex_none().items_center().pr(4).bg(tone.gutter)
          .child(div().flex_1().text_right().text_color(tone.number).child(String(row?.number ?? ""))))
        .child(row?.spans
          ? h_flex().flex_1().min_w(0).items_center().overflow_hidden()
              .children(row.spans.map(span=>div().flex_none().text_color(span.color).child(span.text)))
          : div().flex_1().min_w(0).truncate().child(row?.text ?? ""));
    };
    return h_flex().w_full().h(height).flex_none().child(cell(left))
      .child(div().w(1).h_full().flex_none().bg(t.border)).child(cell(right));
  }
  bar(){
    const f=focused(), ps=panes(), list=ps.filter(p=>p.tab===f?.tab);
    const all=spaces(), active=all.find(s=>s.active);
    if(this.hiddenActive && (active?.tabs.find(t=>t.active)?.id!==this.hiddenActive ||
      shared(hiddenKey)!==this.hiddenActive)) this.hiddenActive=null;
    const {shown,known}=globalTabs(all,this.order,this.knownTabs,this.hiddenActive);
    this.knownTabs=known;
    this.order=shown.map(tab=>tab.id);
    const index=shown.findIndex(tab=>tab.active);
    if(index>=0 && (index!==this.visibleIndex || shown[index].id!==this.visibleId)){
      this.tabScroll.scroll_to_item(index);
      this.visibleIndex=index;
      this.visibleId=shown[index].id;
    }
    const strip=h_flex().id("global-tabs").flex_1().min_w(0).h_full().items_center()
      .overflow_x_scroll().track_scroll(this.tabScroll);
    shown.forEach((tab,i)=>{
      const owner=all.find(s=>s.id===tab.owner);
      const lead=ps.find(p=>p.tab===tab.id && p.status) || ps.find(p=>p.tab===tab.id);
      const title=tab.named?tab.name:lead?.name||lead?.title||lead?.app||lead?.mod||owner.name;
      const color=tab.active?cyan:dim;
      strip.child(h_flex().id("global-"+tab.id).w(172).h(36).flex_none().items_center()
        .border_b(2).border_color(tab.active?cyan:"#393052").bg(tab.active?"#19183d":"#080610")
        .child(h_flex().id("select-"+tab.id).flex_1().min_w(0).h_full().items_center().pl(8).gap(7)
          .cursor_pointer().hover(e=>e.bg("#241442")).tooltip([owner.name,owner.branch,title].filter(Boolean).join(" / "))
          .role("button").accessibility_label(title).on_mouse_down("left",(_,cx)=>cx.stop_propagation())
          .on_click(()=>revealTab(tab.id))
          .child(txt(String(i+1),tab.active?cyan:violet).text_size(11)).child(name(title,color)))
        .child(button("hide-"+tab.id,"×",cx=>{
          this.order=this.order.filter(id=>id!==tab.id);
          if(tab.active){
            this.hiddenActive=tab.id;
            this.visibleId=null;
            setShared(hiddenKey,tab.id);
          }
          cx.notify();
        },color).accessibility_label("Hide tab").tooltip("Hide tab and keep session running")));
    });
    const controls=base(h_flex()).items_center().pl(86).pr(8).gap(4)
      .child(button("side",">_ NEON FORGE",()=>run("layout.toggle",{id:"sidebar"}),cyan))
      .child(strip)
      .child(button("new","+ Tab",()=>{select("main");run(active?"tab.new":"space.new");},white));
    const missing=this.detached.get(f?.tab);
    if(missing) controls.child(button("recover","Recover",cx=>this.arrange("tile",cx,missing),pink));
    for(const mode of ["Tile","Master","Focus"]){
      const zoom=list.some(p=>p.zoomed);
      const selected=zoom?mode==="Focus":this.modes.get(f?.tab)?.mode===mode.toLowerCase();
      controls.child(button(mode,zoom&&mode==="Focus"?"Restore":mode,cx=>{
        select("main");this.arrange(mode.toLowerCase(),cx);
      },selected?cyan:dim));
    }
    return controls.child(button("diff","Diff",()=>select("diff"),pink));
  }
  async inspectTask(t){
    const r=await hc(["get",t.address,"--json"]);
    if(r.code!==0)throw Error(r.stderr.trim()||"hc get exited "+r.code);
    const current=JSON.parse(r.stdout);
    if(!sameTask(t,current) || !current.pid || !current.created_ms)
      throw Error("Terminal identity changed: "+t.address);
    return current;
  }
  refreshRoots(cx){
    if(this.readingRoots)return;
    const tabs=new Set(spaces().filter(s=>!s.machine).flatMap(s=>s.tabs.map(t=>t.id)));
    const dirs=new Set(panes().filter(p=>tabs.has(p.tab)&&p.branch&&p.cwd?.startsWith("/")).map(p=>p.cwd));
    for(const path of this.roots.keys())if(!dirs.has(path))this.roots.delete(path);
    const pending=[...dirs].filter(path=>!this.roots.has(path));
    if(!pending.length)return;
    this.readingRoots=true;
    cx.spawn(async cx=>{
      try{
        for(const cwd of pending){
          try{
            const result=await exec("git",["--no-optional-locks","rev-parse","--show-toplevel",
              "--path-format=absolute","--git-dir","--git-common-dir"],{cwd,timeout:2500});
            const parts=result.stdout.trimEnd().split("\n");
            if(result.code!==0||parts.length!==3||!parts.every(p=>p.startsWith("/")))
              throw Error(result.stderr?.trim()||"Git worktree unavailable");
            const [root,dir,common]=parts;
            this.roots.set(cwd,{root,linked:dir!==common});
          }catch(e){
            this.roots.set(cwd,{error:String(e)});
          }
        }
      }finally{this.readingRoots=false;cx.notify();}
    });
  }

  refreshPorts(cx){
    if(this.scanningPorts)return;
    const tasks=tagged(terminals());
    const local=spaces().filter(s=>!s.machine && s.folder?.startsWith("/") && s.folder!=="/");
    if(!tasks.length&&!local.length){this.agentSnapshots.clear();this.listeners.clear();this.external.clear();this.scanError=null;return;}
    this.scanningPorts=true;
    cx.spawn(async cx=>{
      const errors=new Map();
      this.scanError=null;
      this.external.clear();
      try{
        const live=[], snapshots=new Map();
        for(const t of tasks){
          try{
            const term=await this.inspectTask(t);
            const {address,pid,created_ms,labels,cwd}=term;
            const interactive=interactiveAgent(term);
            if(interactive)snapshots.set(address,{address,pid,created_ms,labels,cwd,state:term.state,interactive});
            live.push({address,pid,created_ms,labels,cwd});
          }catch(e){errors.set(t.address,String(e));}
        }
        this.agentSnapshots=snapshots;
        const [ps,ls]=await Promise.all([
          live.length?exec("ps",["-axo","pid=,ppid="],{timeout:3000}):{code:0,stdout:""},
          exec("lsof",["-nP","-iTCP","-sTCP:LISTEN","-Fpcn"],{timeout:3000})
        ]);
        if(ps.code!==0)throw Error(ps.stderr.trim()||"ps exited "+ps.code);
        if(ls.code!==0 && !(ls.code===1 && !ls.stderr && !ls.stdout))
          throw Error(ls.stderr.trim()||"lsof exited "+ls.code);
        const unowned=new Map();
        this.listeners=listening(live,ps.stdout,ls.stdout,unowned);
        if(local.length && unowned.size){
          try{
            const dirs=await exec("lsof",["-nP","-a","-p",[...unowned.keys()].join(","),"-d","cwd","-Fpcn"],{timeout:3000});
            if(dirs.code!==0 && !(dirs.code===1&&!dirs.stderr))
              throw Error(dirs.stderr.trim()||"lsof cwd exited "+dirs.code);
            this.external=directoryPorts(local,unowned,dirs.stdout,this.listeners);
          }catch(e){this.scanError=String(e);}
        }
      }catch(e){
        this.scanError=String(e);
        this.listeners.clear();
        for(const t of tasks)if(!errors.has(t.address))errors.set(t.address,String(e));
      }finally{
        this.portErrors=errors;
        this.scanningPorts=false;
        cx.notify();
      }
    });
  }
  openTask(t,space,cx){
    cx.spawn(async ()=>{
      try{
        const term=await this.inspectTask(t);
        if(t.interactive){
          const fg=interactiveAgent(term);
          if(!fg||fg.pid!==t.interactive.pid||fg.cwd!==t.interactive.cwd||fg.app!==t.interactive.app||
            term.labels["herdr.space"]!==t.labels["herdr.space"])
            throw Error("Foreground agent or workspace changed: "+t.address);
        }
        const pane=panes().find(p=>p.terminal===t.address);
        if(pane){revealTab(pane.tab);run("pane.focus",{pane:pane.pane});return;}
        const local=spaces().find(s=>!s.machine && (space?s.id===space.id:s.active));
        if(!local)throw Error("Select a local space first.");
        if(!local.active)run("space.select",{id:local.id});
        select("main");
        run("terminal.keep",{terminal:t.address,place:"tab"});
      }catch(e){notify({title:"Task terminal",body:String(e),level:"warning"});}
    });
  }
  taskRow(t,space,pane){
    const info=this.listeners.get(t.address);
    const current=info && sameTask(t,info.term)?info:null;
    const ports=current?.ports.map(port=>":"+port).join(" ");
    const agent=!pane&&t.interactive;
    const title=agent?.title||t.labels.channel||t.cwd?.split("/").pop()||t.name||t.address;
    const error=this.portErrors?.get(t.address);
    return h_flex().id("task-"+t.address).h(32).flex_none().items_center().gap(8).pl(14).pr(6)
      .bg(pane?.focused?"#19183d":"#080610").cursor_pointer().hover(e=>e.bg("#241442"))
      .role("button").accessibility_label(title).tooltip([title,agent?.app,t.labels.task,t.address,agent?.cwd||t.cwd,ports,error].filter(Boolean).join(" / "))
      .on_click((_,cx)=>this.openTask(agent?t:(current?.term??t),space,cx))
      .child(txt(agent?"◈":">_",agent?cyan:violet)).child(name(title,pane?.focused?cyan:white))
      .child(txt(agent?"Attach":error?"Unknown":ports||"TTY",agent?cyan:error?pink:ports?cyan:dim).text_size(11));
  }
  sidebar(){
    const all=panes(), f=focused(), places=spaces();
    const tasks=tagged(terminals());
    const byAddress=new Map(tasks.map(t=>[t.address,t]));
    const groups=taskGroups(tasks.map(t=>{
      const snapshot=this.agentSnapshots.get(t.address);
      return snapshot && !t.parent && sameTask(t,snapshot) ? {...t,pid:snapshot.pid,created_ms:snapshot.created_ms,interactive:snapshot.interactive} : t;
    }),places,all);
    const scope=(all,cx)=>{this.showAll=all;cx.notify();};
    const root=base(v_flex()).px(9).pt(10).gap(4).track_focus(this.scopeFocus)
      .on_key_down((e,cx)=>{
        if(!["left","right","enter","space"].includes(e.key))return;
        cx.stop_propagation();
        scope(e.key==="right"||e.key!=="left"&&!this.showAll,cx);
      });
    root.child(h_flex().items_center().px(4).child(name("WORKSPACES",dim))
      .child(button("active","Active",cx=>scope(false,cx),this.showAll?dim:cyan))
      .child(button("all","All",cx=>scope(true,cx),this.showAll?cyan:dim))
      .child(button("space","+",()=>run("space.new"),cyan).tooltip("New Space")));
    if(this.scanError)root.child(name(this.scanError,pink).flex_none().tooltip(this.scanError).text_size(11));
    const list=v_flex().id("tree").flex_1().min_h(0).overflow_y_scroll();
    for(const s of this.showAll?places:activeSpaces(places,all,this.visits,Date.now(),groups)){
      const folded=this.fold.has(s.id);
      const ids=new Set(s.tabs.map(tab=>tab.id));
      const summary=branchSummary(s,all.filter(p=>ids.has(p.tab)),this.roots);
      list.child(h_flex().id("s-"+s.id).h(40).flex_none().gap(8).items_center().px(6)
        .border_t(1).border_color("#393052").cursor_pointer().hover(e=>e.bg("#18142b"))
        .on_click((_,cx)=>{
          if(s.active||folded) folded?this.fold.delete(s.id):this.fold.add(s.id);
          if(!s.active) run("space.select",{id:s.id});
          select("main");cx.notify();
        }).child(txt(folded?"›":"⌄",dim)).child(summary?.linked?txt("WT",violet):txt("⬡",cyan))
        .child(name(s.name,s.active?cyan:white).font_weight(600))
        .child(div().size(6).rounded_full().flex_none().bg(ink[s.status]||dim)));
      if(folded) continue;
      if(summary)list.child(h_flex().h(20).flex_none().items_center().pl(36).pr(6)
        .tooltip(summary.tooltip).child(name(summary.label,"#b6a2e2").text_size(12)));
      for(const [offset,tab] of s.tabs.entries()){
        const rows=all.filter(p=>p.tab===tab.id);
        const hasTab=tab.named||!rows.length||s.tabs.length>1;
        if(hasTab){
          list.child(h_flex().id("t-"+tab.id).h(29).flex_none().pl(14).items_center().gap(8)
            .cursor_pointer().hover(e=>e.bg("#18142b")).on_click(()=>{
              revealTab(tab.id);
            }).child(txt(offset===s.tabs.length-1?"└─":"├─",dim)).child(txt("◇",violet))
            .child(name(tab.named?tab.name:"Tab "+(offset+1),s.active&&tab.active?white:dim)));
        }
        rows.forEach((p,i)=>{
          const task=byAddress.get(p.terminal);
          const info=this.listeners.get(p.terminal);
          if(task && (!p.status || (info?.ports.length && sameTask(task,info.term)))){
            list.child(this.taskRow(task,s,p));return;
          }
          const on=p.pane===f?.pane;
          list.child(h_flex().id("p-"+p.pane).h(32).flex_none().items_center().gap(8).pl(hasTab?30:6).pr(6)
            .border_l(2).border_color(on?cyan:"#080610").bg(on?"#19183d":"#080610")
            .cursor_pointer().hover(e=>e.bg("#241442")).on_click(()=>{
              revealTab(tab.id);run("pane.focus",{pane:p.pane});
            }).child(txt(i===rows.length-1?" └":" ├","#8781aa"))
            .child(txt(p.status?"◈":p.mod?"▤":">_",p.status?cyan:violet))
            .child(name(p.name||p.title||p.app||p.mod||"Terminal",on?cyan:white))
            .child(txt(label[p.status]||p.mod||"TTY",ink[p.status]||dim).text_size(11)));
        });
      }
      for(const t of groups.get(s.id)??[])list.child(this.taskRow(t,s));
      for(const {folder,command,port} of this.external.get(s.id)??[]){
        if(s.machine||s.folder!==folder)continue;
        list.child(h_flex().h(29).flex_none().items_center().gap(8).pl(14).pr(6)
          .tooltip(command+" / "+folder+" / TCP :"+port)
          .child(txt("⚡︎",ink.working)).child(name(command,white)).child(txt(":"+port,cyan)));
      }
    }
    for(const [key,rows] of groups){
      if(!key.startsWith("task:"))continue;
      list.child(h_flex().h(32).flex_none().items_center().px(6).child(name(rows[0].labels.task,violet)));
      for(const t of rows)list.child(this.taskRow(t,null));
    }
    return root.child(list);
  }
  header(){
    const p=panes().find(p=>p.pane===props()?.pane);
    return base(h_flex()).items_center().px(10).gap(10)
      .child(txt(p?.status?"◈":">_",p?.focused?cyan:violet))
      .child(name(p?.name||p?.title||"Terminal",p?.focused?white:dim))
      .child(txt(label[p?.status]||p?.branch||"",ink[p?.status]||dim));
  }
  readDiff(cx,path){
    const f=focused(), ticket=++this.request;
    this.rows=[];this.files=[];this.message="Reading Git changes...";cx.notify();
    cx.spawn(async cx=>{
      try{
        if(!f?.cwd||spaces().find(s=>s.active)?.machine) throw Error("Focus a local repository terminal first.");
        const args=["--no-optional-locks","--literal-pathspecs","-c","core.fsmonitor=false","diff",
          "--no-renames","--no-ext-diff","--no-textconv","--no-color","--relative"];
        const result=await exec("git",args.concat(path?["HEAD","--",path]:["--name-only","-z","HEAD","--"]),{cwd:f.cwd,timeout:8000});
        if(ticket!==this.request)return;
        if(result.code)throw Error(result.stderr||"git diff exited "+result.code);
        if(focused()?.cwd!==f.cwd) throw Error("Directory changed. Refresh to read the new directory.");
        this.message="";
        if(!path){
          this.files=result.stdout.split("\0").filter(Boolean);
          if(!this.files.length)this.message="No tracked changes under this directory.";
        }else{
          if(result.stdout.length>90000)throw Error("Patch exceeds 90,000 characters. Inspect it in Git.");
          const lines=result.stdout.trimEnd().split("\n");
          const start=lines.findIndex(l=>l.startsWith("@@ "));
          if(start<0)throw Error("No text hunks. The file may be binary, unchanged or mode-only.");
          this.rows=pairRows(diffRows(lines.slice(start)));
          highlightPairs(this.rows,path);
          this.message=path+"    HEAD  /  WORKTREE";
        }
      }catch(error){if(ticket===this.request)this.message=String(error.message||error);}
      cx.notify();
    });
  }
  diff(){
    const box=base(v_flex()).on_size_change((bounds,cx)=>{
      const width=Math.floor(bounds.width/settings().zoom);
      if(width>0&&width!==this.width){this.width=width;cx.notify();}
    });
    box.child(h_flex().items_center().px(8).h(40).flex_none()
      .child(button("back","Back",()=>select("main"),cyan))
      .child(button("refresh","Refresh files",cx=>this.readDiff(cx),pink))
      .child(name(this.message??"Refresh to inspect tracked changes in the focused directory.",white)));
    const list=v_flex().id("patch").min_h(0).flex_1().overflow_y_scroll();
    for(const path of this.files||[])list.child(button("file-"+path,path,cx=>this.readDiff(cx,path),white));
    const t=theme();
    for(const row of visualRows(this.rows||[],Math.max(8,Math.floor((this.width/2-70)/8))))
      list.child(this.diffRow(row,t,12));
    return box.child(list);
  }
  render(){
    switch(props()?.part){
      case "bar":return this.bar();
      case "sidebar":return this.sidebar();
      case "diff":return this.diff();
      default:return this.header();
    }
  }
}

// 只处理本机有明确任务标签的终端, 不读取会话正文.
export function tagged(terms) {
  return terms.filter(t=>/^t[a-zA-Z0-9]+$/.test(t.address) && t.state==="live" &&
    t.labels?.agent && t.labels?.task);
}

export function sameTask(a,b) {
  return b?.state==="live" && a.address===b.address && a.cwd===b.cwd &&
    a.labels.agent===b.labels?.agent && a.labels.task===b.labels?.task &&
    a.labels.channel===b.labels?.channel &&
    (a.pid==null || a.pid===b.pid) && (a.created_ms==null || a.created_ms===b.created_ms);
}

// 查询结果只保留识别前台进程和展示所需的字段, 不缓存命令行参数.
export function interactiveAgent(term){
  const fg=term.foreground;
  if(term.state!=="live"||term.parent||term.labels?.["wm.task"]||!term.labels?.agent||!term.labels.task||
    !term.pid||!term.created_ms||!fg?.pid||!fg.cwd?.startsWith("/")||!Array.isArray(fg.argv)||
    fg.argv[0]?.split("/").pop()!==fg.name)return null;
  const excluded={
    codex:["exec","e","review","app-server","mcp-server","mcp","login","logout","sandbox","apply"],
    claude:["-p","--print","--sdk-url","mcp","auth"],
    pi:["-p","--print","--mode","--export"]
  }[fg.name];
  if(!Array.isArray(excluded)||fg.argv.slice(1).some(arg=>excluded.includes(arg.split("=")[0])))return null;
  return {pid:fg.pid,cwd:fg.cwd,app:fg.name,title:term.title||term.name||term.labels.task};
}

function localOwner(local,cwd){
  if(!cwd?.startsWith("/"))return null;
  const matches=local.filter(s=>s.folder?.startsWith("/") && s.folder!=="/" &&
    (cwd===s.folder || cwd.startsWith(s.folder+"/"))).sort((a,b)=>b.folder.length-a.folder.length);
  return matches[0]?.folder===matches[1]?.folder?null:matches[0];
}

export function activeSpaces(places,panes,visits,now,groups=new Map()){
  const busy=new Set(["working","blocked","monitoring","review"]);
  const tabs=new Set(panes.filter(p=>p.focused||busy.has(p.status)).map(p=>p.tab));
  return places.filter(s=>s.active||busy.has(s.status)||s.tabs.some(t=>tabs.has(t.id))||
    groups.get(s.id)?.some(t=>t.interactive)||
    (visits.has(s.id)&&now-visits.get(s.id)<86400000));
}

export function taskGroups(terms,spaces,panes) {
  const attached=new Map(panes.filter(p=>p.terminal).map(p=>[p.terminal,p]));
  const local=spaces.filter(s=>!s.machine);
  const groups=new Map();
  for(const t of terms){
    if(attached.has(t.address))continue;
    const task=t.labels.task;
    const parent=attached.get(t.parent);
    const owner=local.find(s=>s.id===t.labels["herdr.space"]) ??
      local.find(s=>parent && s.tabs.some(tab=>tab.id===parent.tab));
    const matches=local.filter(s=>s.name===task || s.folder?.split("/").pop()===task);
    const target=owner ?? (t.interactive ? localOwner(local,t.interactive.cwd) :
      (matches.length===1?matches[0]:localOwner(matches.length?matches:local,t.cwd)));
    const key=target?.id ?? "task:"+task;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(t);
  }
  return groups;
}

// 一次读取进程树, 将开发服务器子进程的监听端口归给最近的终端进程.
export function listening(terms,processes,sockets,unowned=new Map()) {
  const parents=new Map(), ports=new Map();
  for(const t of terms)if(t.pid>1)ports.set(t.pid,new Set());
  for(const line of processes.trim().split("\n")){
    const [pid,parent]=line.trim().split(/\s+/).map(Number);
    if(pid>1)parents.set(pid,parent);
  }
  let owner,listener,command;
  for(const line of sockets.split("\n")){
    if(line.startsWith("p")){
      let pid=Number(line.slice(1));
      listener=pid;
      command="";
      const seen=new Set();
      while(parents.has(pid) && !ports.has(pid) && !seen.has(pid)){
        seen.add(pid);
        pid=parents.get(pid);
      }
      owner=ports.get(pid);
    }else if(line.startsWith("c")){
      command=line.slice(1);
    }else if(line.startsWith("n") && Number.isSafeInteger(listener) && listener>1){
      if(["codex","claude","agy","herdr","herdr-app"].includes(command.toLowerCase()))continue;
      const port=Number(line.slice(line.lastIndexOf(":")+1));
      if(!Number.isInteger(port)||port<1||port>65535)continue;
      if(owner)owner.add(port);
      else{
        if(!unowned.has(listener))unowned.set(listener,{command,ports:new Set()});
        unowned.get(listener).ports.add(port);
      }
    }
  }
  return new Map(terms.map(t=>[t.address,{term:t,ports:[...(ports.get(t.pid)??[])].sort((a,b)=>a-b)}]));
}

// 不接管外部进程. 二次核对进程名和当前目录, 遇到同路径或同端口冲突时不分配.
export function directoryPorts(places,unowned,records,known){
  const local=places.filter(s=>!s.machine);
  const seen=new Set([...known.values()].flatMap(t=>t.ports));
  const results=new Map(), candidates=new Map();
  let proc,command;
  for(const line of records.split("\n")){
    if(line.startsWith("p")){proc=unowned.get(Number(line.slice(1)));command=null;}
    else if(line.startsWith("c"))command=line.slice(1);
    else if(proc && command && proc.command===command && line.startsWith("n/")){
      const space=localOwner(local,line.slice(1));
      if(!space)continue;
      for(const port of proc.ports){
        if(seen.has(port))continue;
        const old=candidates.get(port);
        candidates.set(port,old!==undefined && (old?.space!==space||old?.command!==command)?null:{space,command});
      }
    }
  }
  for(const [port,item] of candidates){
    if(!item)continue;
    const {space,command}=item;
    if(!results.has(space.id))results.set(space.id,[]);
    results.get(space.id).push({folder:space.folder,command,port});
  }
  return results;
}

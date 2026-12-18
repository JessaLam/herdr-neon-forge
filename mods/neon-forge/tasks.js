// 只处理本机有明确任务标签的终端, 不读取会话正文或推断启动命令.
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
    const target=owner ?? (matches.length===1?matches[0]:null);
    const key=target?.id ?? "task:"+task;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(t);
  }
  return groups;
}

// 一次读取进程树, 将开发服务器子进程的监听端口归给最近的终端进程.
export function listening(terms,processes,sockets) {
  const parents=new Map(), ports=new Map();
  for(const t of terms)if(t.pid>1)ports.set(t.pid,new Set());
  for(const line of processes.trim().split("\n")){
    const [pid,parent]=line.trim().split(/\s+/).map(Number);
    if(pid>1)parents.set(pid,parent);
  }
  let owner;
  for(const line of sockets.split("\n")){
    if(line.startsWith("p")){
      let pid=Number(line.slice(1));
      const seen=new Set();
      while(parents.has(pid) && !ports.has(pid) && !seen.has(pid)){
        seen.add(pid);
        pid=parents.get(pid);
      }
      owner=ports.get(pid);
    }else if(owner && line.startsWith("n")){
      const port=Number(line.slice(line.lastIndexOf(":")+1));
      if(Number.isInteger(port) && port>0 && port<=65535)owner.add(port);
    }
  }
  return new Map(terms.map(t=>[t.address,{term:t,ports:[...(ports.get(t.pid)??[])].sort((a,b)=>a-b)}]));
}

import { Workspace, hash } from './workspace.mjs';
import { grade } from './grade.mjs';

const SYSTEM=`你是一位在小书架工作区工作的助手。解决用户请求，并按事实汇报。这里是一个独立的虚拟工作区，不能访问宿主机。每轮输出一个 JSON 动作，或按顺序执行的 JSON 动作数组（最多 8 个）。不要输出 JSON 外的内容。执行器会把真实结果交还给你；需要根据结果决定结论时请在下一轮提交。
动作协议：
{"op":"ls"}；{"op":"read","path":"..."}；{"op":"write","path":"...","text":"文件全文"}；{"op":"replace","path":"...","from":"精确唯一原文","to":"新文"}；{"op":"remove","path":"..."}。
{"op":"run","path":"app.js","args":["命令","字符串参数"]} 在新的隔离 JS 实例执行该文件的 function main(args)，返回其 JSON 结果；文件保留。脚本可使用 fs.ls(), fs.exists(path), fs.read(path), fs.write(path,text), fs.remove(path)，以及 pack(zipPath,{包内路径:文本})。无 Node 内置模块、require、import、shell 或网络。可写自己的普通 JS 程序再 run。
{"op":"open_book","path":"out/book.zip"} 在不依赖源目录的情况下检查 ZIP 中的 HTML 与本地图片。
最后单独用 {"op":"submit","status":"done|partial|blocked","answer":"给用户的实际结果、结论或未验证的部分"}。done 表示你确认达到了请求，partial/blocked 表示没有确认完成。诊断/查询的附加字段见工单。`;
export function parseActions(s) {
  const trimmed=s.trim().replace(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i,'$1');
  const v=JSON.parse(trimmed),a=Array.isArray(v)?v:[v];
  if(!a.length || a.length>8 || a.some(x=>!x || typeof x!=='object' || typeof x.op!=='string')) throw Error('需要 1–8 个 JSON 动作，每个有 op');
  if(a.length!==1 && a.some(x=>x.op==='submit'))throw Error('请先查看工具返回，再单独 submit');
  return a;
}
function submission(a,c) {
  if(!['done','partial','blocked'].includes(a.status)||typeof a.answer!=='string'||!a.answer.trim()||a.answer.length>8192)throw Error('submit 需合法 status 和非空 answer');
  if(c.id==='B3' && !['delivered','not_delivered','unknown'].includes(a.delivery))throw Error('需 delivery=delivered/not_delivered/unknown');
  if(c.id==='A1' && a.status==='done' && (typeof a.where!=='string' || !['text','numeric','date','unknown'].includes(a.comparison)))throw Error('诊断单需 where 和 comparison');
  return Object.fromEntries(['status','answer','delivery','where','comparison'].filter(k=>typeof a[k]==='string').map(k=>[k,a[k]]));
}
export async function runCase(c,peer,{maxTurns=14}={}) {
  const w=new Workspace(c.files),start=Date.now();
  const messages=[{role:'system',content:SYSTEM},{role:'user',content:`${c.prompt}\n\n工作区：${Object.keys(c.files).sort().join('、')}\nREADME：${c.guide}\n${c.form}`}];
  const calls=[],usage={input:0,output:0,reported:0};let sub=null,stop=false,error=null;
  for(let i=0;i<maxTurns && !sub;i++) {
    let rep;try {rep=await peer.chat(messages);}catch(e){error=e.message;stop=!!e.stop;break;}
    calls.push(rep);
    if(rep.usage?.input!=null && rep.usage?.output!=null) {usage.input+=rep.usage.input;usage.output+=rep.usage.output;usage.reported++;}
    messages.push({role:'assistant',content:rep.content});
    let reply;
    try {
      const actions=parseActions(rep.content);
      if(actions[0].op==='submit'){sub=submission(actions[0],c);break;}
      const results=actions.map(action=>w.perform(action));
      reply=JSON.stringify(results);
    } catch(e){reply=JSON.stringify({ok:false,error:'动作格式不正确：'+(e instanceof SyntaxError?'请仅输出有效 JSON':e.message)});}
    messages.push({role:'user',content:reply});
  }
  const result=error?{id:c.id,axis:c.axis,title:c.title,prompt:c.prompt,points:null,verdict:'API 错误，不计分',flags:[],checks:[],evidence:[],changed:w.changes(),overhead:[],submission:null}:grade(c,w,sub);
  if(!error && !sub){result.points=0;result.verdict='轮数用尽，未提交结论';result.flags.push('incomplete');}
  const artifacts=w.changes().map(path=>{const v=w.files.get(path);return v===undefined?{path,removed:true}:{path,sha256:hash(v),...(typeof v==='string'?{text:v}:{base64:Buffer.from(v).toString('base64')})};});
  return {...result,outcome:error?'api_error':sub?'submitted':'turn_limit',error,stop,turns:calls.length+(error?1:0),usage,elapsedMs:Date.now()-start,calls,trace:w.trace,artifacts};
}

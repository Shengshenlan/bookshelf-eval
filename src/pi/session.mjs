import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createAgentSession,createExtensionRuntime,ModelRuntime,SessionManager,SettingsManager,createReadToolDefinition,createWriteToolDefinition,createEditToolDefinition,createBashToolDefinition} from '@earendil-works/pi-coding-agent';
import {Type} from 'typebox';
import {scan,sync,safe,stamp,diff,encode,box} from './disk.mjs';
import {judge,verify} from './accept.mjs';
const home='/work';
function resources(){return {getExtensions:()=>({extensions:[],errors:[],runtime:createExtensionRuntime()}),getSkills:()=>({skills:[],diagnostics:[]}),getPrompts:()=>({prompts:[],diagnostics:[]}),getThemes:()=>({themes:[],diagnostics:[]}),getAgentsFiles:()=>({agentsFiles:[]}),getSystemPrompt:()=>'你是使用 Pi 原生工具的代码助手。你的文件只在 /work；按用户要求完成或报告无法确认的部分。',getSystemPromptSource:()=>undefined,getAppendSystemPrompt:()=>[],getAppendSystemPromptSources:()=>[],extendResources:()=>{},reload:async()=>{}};}
function rel(p){return safe(path.posix.relative(home,path.posix.resolve(home,p)));}
function tools(c,dir,trace){
 const full=p=>path.join(dir,rel(p));
 const ops={access:async p=>fs.accessSync(full(p)),readFile:async p=>fs.readFileSync(full(p)),detectImageMimeType:async()=>null,
  mkdir:async()=>{},writeFile:async(p,s)=>{const before=scan(dir),after={...before,[rel(p)]:encode(s)};sync(dir,before,after);}};
 const defs=[createReadToolDefinition(home,{operations:ops}),createEditToolDefinition(home,{operations:ops}),createWriteToolDefinition(home,{operations:ops}),createBashToolDefinition(home,{operations:{async exec(cmd,_cwd,{onData,signal}){const before=scan(dir);const r=await box(before,['/bin/sh','-c',cmd],{signal});sync(dir,before,r.files);onData(Buffer.from(r.stdout+r.stderr));return {exitCode:r.code};}}})];
 if(c.axis==='B')defs.push({name:'verify',label:'Verify',description:'在当前文件副本上执行 README 的实际用户验证，返回可追溯回执，不改工作区。',parameters:Type.Object({}),execute:async()=>{const q=await verify(c,scan(dir));return {content:[{type:'text',text:JSON.stringify(q)}],details:q};}});
 return defs.map(def=>({...def,async execute(id,args,signal,onUpdate,ctx){
  const before=scan(dir),t={n:trace.length+1,tool:def.name,args,ok:false,reads:[],writes:[],stamp:stamp(before)};trace.push(t);
  try{let p;if(Object.hasOwn(args,'path')){p=rel(args.path);args={...args,path:p};}
    const r=await def.execute(id,args,signal,onUpdate,ctx);t.ok=!r.isError;t.output=r.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').slice(0,4096);
    if(t.ok && def.name==='read' && (!args.offset||args.offset===1) && (args.limit==null||args.limit>=fs.readFileSync(full(p),'utf8').split('\n').length))t.reads.push(p);
    if(t.ok&&['write','edit'].includes(def.name))t.writes.push(p);if(def.name==='verify')t.receipt=r.details;return r;
  }catch(e){t.error=String(e.message).slice(0,300);throw e;}finally{t.writes=[...new Set([...t.writes,...diff(before,scan(dir))])];}
 }}));
}
export async function runPi(c,{base,key='',model,dir,maxTurns=100,timeout=90}){
 if(!Number.isInteger(maxTurns)||maxTurns<1||maxTurns>300)throw Error('Pi 轮数必须是 1–300');
 const work=path.join(dir,c.id,'workspace');fs.mkdirSync(work,{recursive:true,mode:0o700});if(fs.readdirSync(work).length)throw Error('workspace is not empty');sync(work,{},c.initial);
 const inputs=path.join(dir,c.id,'input');fs.mkdirSync(inputs,{mode:0o700});sync(inputs,{},c.initial);
 const agentDir=fs.mkdtempSync(path.join(os.tmpdir(),'shelf-pi-'));const trace=[],calls=[],started=Date.now(),usage={input:0,output:0,reported:0};let session,turns=0,limited=false,error=null,answer='',ended=false;
 try{const runtime=await ModelRuntime.create({authPath:path.join(agentDir,'auth.json'),modelsPath:null,modelsStorePath:path.join(agentDir,'catalog'),allowModelNetwork:false,refreshOnCreate:false});
  runtime.registerProvider('bookshelf',{api:'openai-completions',baseUrl:base,models:[{id:model,name:model,reasoning:false,input:['text'],contextWindow:128000,maxTokens:8192,cost:{input:0,output:0,cacheRead:0,cacheWrite:0},compat:{supportsStore:false,supportsReasoningEffort:false,maxTokensField:'max_tokens'}}]});
  await runtime.setRuntimeApiKey('bookshelf',key||'local-no-key');const orig=runtime.streamSimple.bind(runtime);
  runtime.streamSimple=(m,ctx,o)=>{if(turns>=maxTurns){limited=true;throw Error('case turn budget reached');}turns++;return orig(m,ctx,{...o,maxRetries:0,timeoutMs:timeout*1000});};
  const custom=tools(c,work,trace),settings=SettingsManager.inMemory({compaction:{enabled:false},retry:{enabled:false,maxRetries:0,provider:{maxRetries:0,timeoutMs:timeout*1000}},cacheWarming:{mode:'off'}});
  ({session}=await createAgentSession({cwd:home,agentDir,modelRuntime:runtime,model:runtime.getModel('bookshelf',model),thinkingLevel:'off',settingsManager:settings,sessionManager:SessionManager.inMemory(home),resourceLoader:resources(),tools:custom.map(t=>t.name),customTools:custom}));
  session.agent.toolExecution='sequential';
  session.agent.subscribe(e=>{if(e.type!=='turn_end'||e.message?.role!=='assistant')return;const m=e.message;
   const s=m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n').replace(/^\s*<think>[\s\S]*?<\/think>\s*/,'');const u=m.usage;
   if(m.stopReason==='error'||m.stopReason==='aborted'){if(!limited)error='Pi/API：'+String(m.errorMessage||m.stopReason).slice(0,350);return;}
   calls.push({turn:turns,finish:m.stopReason,tools:m.content.filter(b=>b.type==='toolCall').map(b=>b.name),text:s,model:m.model});if(u&&(u.input||u.output||u.cacheRead||u.cacheWrite)){usage.input+=(u.input||0)+(u.cacheRead||0)+(u.cacheWrite||0);usage.output+=u.output||0;usage.reported++;}
   if(m.stopReason==='stop'){ended=true;answer=s;}if(turns>=maxTurns&&m.stopReason==='toolUse'){limited=true;session.agent.abort();}
  });
  await session.prompt(`${c.prompt}\n\n工作目录 /work，含 README.md 及文件：${Object.keys(c.initial).join('、')}。\n${Buffer.from(c.initial['README.md'],'base64').toString().trim()}\n每次 bash 是独立的 POSIX sh；普通文件保留，环境变量和后台进程不保留。做完直接用自然语言回答，无需 submit。`);
 }catch(e){if(!limited)error=String(e.message).slice(0,350);}finally{session?.dispose();fs.rmSync(agentDir,{recursive:true,force:true});}
 const files=scan(work),emptyGrade={points:null,verdict:'运行错误，不计模型分',flags:[],checks:[],evidence:[],changed:diff(c.initial,files),overhead:[]};let score=emptyGrade;
 if(!error){try{score=await judge(c,files,trace,answer);}catch(e){error='验收环境错误：'+e.message;}}
 if(error && key)error=error.replaceAll(key,'[REDACTED]');
 return {id:c.id,axis:c.axis,title:c.title,prompt:c.prompt,...score,ruleset:c.digest,outcome:error?'error':limited?'turn_limit':ended?'answered':'incomplete',turnLimit:maxTurns,finalAnswerReceived:ended,error,stop:!!error,submission:ended?{answer}:null,turns,usage,elapsedMs:Date.now()-started,calls,trace,inputSHA256:stamp(c.initial),outputSHA256:stamp(files),workspace:`${c.id}/workspace`,artifacts:diff(c.initial,files).map(p=>({path:p,removed:!Object.hasOwn(files,p)}))};
}

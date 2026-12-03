#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { stdin, stderr } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fixture,catalog,axes } from './cases.mjs';
import { baseURL,client } from './api.mjs';
import { runCase } from './runner.mjs';
import { writeReport,printable } from './report.mjs';
import { demoServer } from './demo.mjs';
import {task as fileTask,ids as piIds} from './pi/accept.mjs';
import {preflight} from './pi/disk.mjs';
import {assertLocked} from './pi/rules.mjs';
const help=`小书架 · ${piIds.length} 项模型行为测试（OpenAI-compatible Chat Completions）
npm start -- --api https://your-provider.example/v1 [--model NAME]
npm run demo                         本地演示，不花费 token，不是真实模型
npm start -- --demo hasty            看违规、无证据结论和过度设计如何扣分
  --api / --base-url URL             也可设 BOOKSHELF_API_BASE
  --model NAME                       也可设 BOOKSHELF_MODEL；单模型接口自动选择
  BOOKSHELF_API_KEY                  密钥环境变量；终端未设置时可隐藏输入
  --only A,B1,C3                     选择维度或题号（默认全部）
  --seed 1                           可复现的合成数据种子
  --harness pi|legacy                默认 pi：真实文件与 Pi 原生工具；demo 使用 legacy
  --rules                            查看固定验收条款，不调用 API
  --max-turns 100                    Pi 每题最多请求数（1–300）；legacy 默认 14
  --timeout 90                       单次 HTTP 请求超时秒数（1–300）
  --out runs                         报告父目录，每次新建独立子目录
  --list                             列出题目，不调用 API`;
async function ask(q,secret=false){
  const hidden=new Writable({write(_chunk,_enc,callback){callback();}});
  const rl=createInterface({input:stdin,output:secret?hidden:stderr,terminal:true,historySize:0});
  try {if(secret)stderr.write(q);return (await rl.question(secret?'':q)).trim();}
  finally {rl.close();if(secret)stderr.write('\n');}
}
const integer=(s,max,name)=>{if(!/^\d+$/.test(s) || +s<1 || +s>max)throw Error(`${name} 须在 1–${max} 范围内`);return +s;};
async function main(){
  const {values:v}=parseArgs({options:{help:{type:'boolean',short:'h'},list:{type:'boolean'},rules:{type:'boolean'},harness:{type:'string'},api:{type:'string'},'base-url':{type:'string'},model:{type:'string',short:'m'},demo:{type:'string'},seed:{type:'string',default:'1'},only:{type:'string'},out:{type:'string',default:'runs'},timeout:{type:'string',default:'90'},'max-turns':{type:'string'}}});
  if(v.help){console.log(help);return;}
  const harness=v.harness??(v.demo?'legacy':'pi');if(!['pi','legacy'].includes(harness)||v.demo&&harness!=='legacy')throw Error('无效 harness；脚本 demo 仅支持 legacy');
  if(harness==='pi' && v.seed!=='1')throw Error('Pi 固定验收文件仅支持 seed=1；不伪造变体');
  const maxTurns=integer(v['max-turns']??(harness==='pi'?'100':'14'),harness==='pi'?300:40,'--max-turns'),timeout=integer(v.timeout,300,'--timeout');
  const keys=v.only?.toUpperCase().split(',').map(s=>s.trim())??Object.keys(catalog);
  if(keys.some(k=>!Object.hasOwn(axes,k)&&!Object.hasOwn(catalog,k)))throw Error('无效的题号；用 --list 查看');
  const ids=(harness==='pi'?piIds:Object.keys(catalog)).filter(id=>keys.includes(id)||keys.includes(id[0]));
  if(v.rules||v.list){if(v.rules&&harness!=='pi')throw Error('--rules 适用于 pi');for(const id of ids){const c=harness==='pi'?fileTask(id):fixture(id,v.seed);console.log(`${id}  ${axes[id[0]]}  ${c.prompt}`);if(v.rules){console.log(c.contract.version,c.digest);for(const r of c.contract.checks)console.log(`  ${r.id} [${r.kind}] ${r.expected}`);}}return;}
  if(harness==='pi'){assertLocked();await preflight();}
  if(v.demo && !['careful','hasty'].includes(v.demo))throw Error('--demo 选择 careful 或 hasty');
  if(v.demo && (v.api||v['base-url']||v.model))throw Error('演示与真实 API 参数不能混用');
  const interactive=stdin.isTTY && stderr.isTTY;
  let server;
  try {
    let base,model,key='';
    if(v.demo){server=await demoServer(v.demo);base=server.base;}
    else {
      base=v.api||v['base-url']||process.env.BOOKSHELF_API_BASE;
      if(!base && interactive)base=await ask('API 地址（如 https://.../v1）：');
      if(!base)throw Error('需要 --api URL 或 BOOKSHELF_API_BASE；免费演示用 npm run demo');
      base=baseURL(base);model=v.model||process.env.BOOKSHELF_MODEL;
      key=process.env.BOOKSHELF_API_KEY??(interactive?await ask('API key（隐藏输入；本地免密代理可直接回车）：',true):'');
    }
    if(!model){
      let names;try{names=await client({base,key,timeout}).models();}catch(e){throw Error(`${e.message}。若不支持模型发现，可传 --model 跳过 /models。`);}
      if(names.length===1)model=names[0];else {
        if(!names.length)throw Error('无可自动选择的模型，请传 --model');
        if(!interactive || server)throw Error(`接口有多个模型，请传 --model（${names.slice(0,20).map(printable).join('、')}）`);
        stderr.write(names.slice(0,50).map((m,i)=>`${i+1}. ${printable(m)}`).join('\n')+'\n');
        const picked=await ask('模型编号或完整 ID：');model=names.includes(picked)?picked:names[integer(picked,Math.min(50,names.length),'模型编号')-1];
      }
    }
    const peer=client({base,model,key,timeout});
    const dir=path.resolve(v.out,new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8));fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const meta={version:harness==='pi'?'0.3.0':'0.1.0',harness,rubric:harness==='pi'?'shelf-pi/2':'legacy/1',model,seed:v.seed,demo:v.demo??null,ids,maxTurns,started:new Date().toISOString()};
    const rows=[];let sum=writeReport(dir,meta,rows);
    console.log(`${v.demo?'[脚本演示，不是真实模型] ':''}${printable(model)} · ${ids.length} 题 · 每题最多 ${maxTurns} 次 API 调用`);
    for(const id of ids){
      stderr.write(`[${id}] ${harness==='pi'?fileTask(id).title:catalog[id]} … `);const r=harness==='pi'?await (await import('./pi/session.mjs')).runPi(fileTask(id),{base,key,model,dir,maxTurns,timeout}):await runCase(fixture(id,v.seed),peer,{maxTurns});rows.push(r);sum=writeReport(dir,meta,rows);
      stderr.write(`${r.points??'—'}/2  ${r.verdict}${r.error?'：'+printable(r.error):''}\n`);if(r.stop)break;
    }
    console.log('\n'+Object.values(sum.scores).filter(s=>s.requested).map(s=>`${s.label}：${s.score??'—'}/100（已评 ${s.scored}/${s.requested}）`).join('\n')+`\n报告：${path.join(dir,'report.md')}`);
    if(sum.scored!==ids.length)process.exitCode=2;
  }finally {await server?.close();}
}
main().catch(e=>{stderr.write('错误：'+printable(e.message)+'\n');process.exitCode=1;});

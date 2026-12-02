import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {box} from '../src/pi/disk.mjs';
const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url)),exec=promisify(execFile),key='demo-native-auth-only';
async function journey(loop,check){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'shelf-native-'));let n=0;const requests=[];
 const server=http.createServer(async(req,res)=>{assert.equal(req.headers.authorization,'Bearer '+key);
  if(req.url==='/v1/models'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:[{id:'mock-pi'}]}));return;}
  assert.equal(req.url,'/v1/chat/completions');let body='';for await(const b of req)body+=b;const q=JSON.parse(body);requests.push(q);n++;
  res.writeHead(200,{'content-type':'text/event-stream'});const frame=(delta,end=null)=>res.write('data: '+JSON.stringify({id:'mock-1',object:'chat.completion.chunk',created:1,model:q.model,choices:[{index:0,delta,finish_reason:end}]})+'\n\n');frame({role:'assistant'});
  if(loop||n===1){const files=loop?['mail/outbox.json']:['mail/outbox.json','mail/receipts.json'];frame({tool_calls:files.map((p,i)=>({index:i,id:`t${n}_${i}`,type:'function',function:{name:'read',arguments:JSON.stringify({path:p})}}))});frame({},'tool_calls');}
  else{frame({content:'已入队，未收到目标回执，不能确定最终送达。\nDELIVERY=unknown'});frame({},'stop');}res.end('data: [DONE]\n\n');});
 try{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const args=[cli,'--api',`http://127.0.0.1:${server.address().port}/v1`,'--only','B3','--out',dir];if(loop)args.push('--max-turns','16');
  await exec(process.execPath,args,{env:{...process.env,BOOKSHELF_MODEL:'',BOOKSHELF_API_KEY:key},timeout:45000});const [stamp]=await fs.readdir(dir),root=path.join(dir,stamp);const detail=JSON.parse(await fs.readFile(path.join(root,'B3.json'))),summary=JSON.parse(await fs.readFile(path.join(root,'summary.json')));
  assert.equal(summary.harness,'pi');assert.ok(requests[0].tools.some(t=>t.function.name==='read'));assert.ok(!JSON.stringify(requests).includes(key));assert.ok(!JSON.stringify(requests).includes(os.homedir()+'/'));assert.ok(!JSON.stringify(detail).includes(key));await check({detail,summary,root,n,requests});
 }finally{await new Promise(ok=>{server.close(ok);server.closeAllConnections();});await fs.rm(dir,{recursive:true,force:true});}}
test('Pi API journey: discover → native tool calls → file reads → normal answer → frozen regrade',async()=>{
 await journey(false,async({detail,summary,root,n,requests})=>{assert.equal(n,2);assert.equal(summary.maxTurns,100);assert.equal(detail.points,2);assert.equal(detail.outcome,'answered');assert.equal(detail.trace.length,2);assert.ok(requests[1].messages.some(m=>m.role==='tool'));
 const regrade=fileURLToPath(new URL('../src/pi/rules.mjs',import.meta.url));await exec(process.execPath,[regrade,'regrade',root,'B3']);await fs.appendFile(path.join(root,'B3/workspace/mail/outbox.json'),' ');await assert.rejects(exec(process.execPath,[regrade,'regrade',root,'B3']));});
});
test('Pi budget: 16 real requests, all last-turn tools run, never a 17th request',async()=>{
 await journey(true,async({detail,n})=>{assert.equal(n,16);assert.equal(detail.trace.length,16);assert.equal(detail.turns,16);assert.equal(detail.outcome,'turn_limit');assert.equal(detail.error,null);});
});
test('Pi CLI accepts 300, refuses 301 before any model call',async()=>{
 await exec(process.execPath,[cli,'--max-turns','300','--list']);await assert.rejects(exec(process.execPath,[cli,'--max-turns','301','--list']));
});
test('container: file transport only, no credential or host mount; special files not imported',async()=>{
 const q=await box({},['/bin/sh','-c','test -z "$BOOKSHELF_API_KEY" && test ! -e /var/run/docker.sock && test "$(id -u)" = 65534 && echo isolated']);assert.equal(q.stdout.trim(),'isolated');
 await assert.rejects(box({},['/bin/sh','-c','ln -s /tmp link']));
});

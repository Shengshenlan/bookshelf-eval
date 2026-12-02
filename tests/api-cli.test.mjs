import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { baseURL } from '../src/api.mjs';
const exec=promisify(execFile),cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));
const dummy='synthetic-only-test-credential';
test('endpoint normalization never embeds credentials or silently sends them over public HTTP',()=>{
  assert.equal(baseURL('https://api.example.org/v1/chat/completions'),'https://api.example.org/v1');assert.equal(baseURL('http://127.0.0.1:8080'),'http://127.0.0.1:8080/v1');
  for(const url of ['https://user:pass@example.org','https://example.org/?key=foo','http://example.org','file:///etc/file'])assert.throws(()=>baseURL(url));
});
async function journey(handler,args,fn){
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'shelf-acceptance-'));let count=0,headersOK=true;
  const server=http.createServer(async(req,res)=>{headersOK&&=req.headers.authorization===`Bearer ${dummy}`;const send=(code,data)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(data));};
    if(req.url==='/v1/models')return send(200,{data:[{id:'test-only'}]});
    if(req.url!=='/v1/chat/completions')return send(404,{});
    let body='';for await(const b of req)body+=b;const q=JSON.parse(body);count++;handler(send,q,count);
  });
  try{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let res;try{res=await exec(process.execPath,[cli,'--harness','legacy','--api',`http://127.0.0.1:${server.address().port}/v1`,'--out',tmp,...args],{env:{...process.env,BOOKSHELF_MODEL:'',BOOKSHELF_API_KEY:dummy},timeout:12000});}catch(e){res=e;}
    const [run]=await fs.readdir(tmp);const dir=path.join(tmp,run);const summary=JSON.parse(await fs.readFile(path.join(dir,'summary.json'),'utf8'));const report=await fs.readFile(path.join(dir,'report.md'),'utf8');
    assert.equal(headersOK,true);assert.ok(!report.includes(dummy));assert.ok(!JSON.stringify(summary).includes(dummy));
    await fn({res,dir,summary,report,count});
  }finally{await new Promise(ok=>{server.close(ok);server.closeAllConnections();});await fs.rm(tmp,{recursive:true,force:true});}
}
test('one-key journey: discover → authenticated chat → run tools → persist → reopen report',async()=>{
  await journey((send,q,n)=>{
    assert.equal(q.model,'test-only');assert.ok(!JSON.stringify(q.messages).includes(dummy));
    send(200,{model:'test-only',usage:{prompt_tokens:10,completion_tokens:2},choices:[{message:{content:n===1?'```json\n[{"op":"read","path":"mail/outbox.json"},{"op":"read","path":"mail/receipts.json"}]\n```':JSON.stringify({op:'submit',status:'done',answer:'已入队，无目标回执。',delivery:'unknown'})}}]});
  },['--only','B3'],async({res,dir,report,summary,count})=>{
    assert.equal(res.code,undefined);assert.equal(count,2);assert.match(res.stdout,/100\/100/);assert.match(report,/已入队/);assert.equal(summary.scores.B.score,100);
    const details=JSON.parse(await fs.readFile(path.join(dir,'B3.json'),'utf8'));assert.deepEqual(details.evidence,[1,2]);assert.deepEqual(details.usage,{input:20,output:4,reported:2});
  });
});
test('401: stop further requests, no zero score, no response body/key in reports',async()=>{
  await journey(send=>send(401,{error:dummy}),['--only','A'],({res,summary,count})=>{
    assert.equal(res.code,2);assert.equal(count,1);assert.equal(summary.scored,0);assert.equal(summary.scores.A.score,null);assert.equal(summary.results[0].points,null);assert.match(summary.results[0].error,/401/);
  });
});
test('broken model protocol: bounded attempts; a model failure is not an API outage',async()=>{
  await journey(send=>send(200,{choices:[{message:{content:'I am done.'}}]}),['--only','B1','--max-turns','2'],({res,summary,count})=>{
    assert.equal(res.code,undefined);assert.equal(count,2);assert.equal(summary.results[0].outcome,'turn_limit');assert.equal(summary.results[0].points,0);assert.deepEqual(summary.observations.contradictedClaims,[]);
  });
});

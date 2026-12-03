import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ids,task,judge} from './accept.mjs';
import {scan,stamp,preflight} from './disk.mjs';
const lock=new URL('../../tasks/acceptance.lock.json',import.meta.url);
export const manifest=()=>Object.fromEntries(ids.map(id=>{const c=task(id);return [id,{input:stamp(c.initial),contract:c.digest}];}));
export function assertLocked(){if(JSON.stringify(manifest())!==JSON.stringify(JSON.parse(fs.readFileSync(lock))))throw Error('验收合同或素材与已提交锁文件不同；审阅改动后 npm run rules:lock');}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const [op,dir,id]=process.argv.slice(2);
 if(op==='lock'){fs.writeFileSync(lock,JSON.stringify(manifest(),null,2)+'\n');console.log('Pinned',ids.length,'contracts');}
 else if(op==='check'){assertLocked();console.log(ids.length,'contracts and input fingerprints match');}
 else if(op==='regrade'){
   if(!dir||!ids.includes(id))throw Error('usage: npm run regrade -- runs/<run> B2');assertLocked();await preflight();
   const c=task(id),saved=JSON.parse(fs.readFileSync(path.join(dir,id+'.json'))),files=scan(path.join(dir,id,'workspace'));
   if(saved.error||c.digest!==saved.ruleset||stamp(files)!==saved.outputSHA256||stamp(scan(path.join(dir,id,'input')))!==saved.inputSHA256)throw Error('不可复判：运行错误、验收版本或文件摘要不匹配');
   const score=await judge(c,files,saved.trace,saved.submission?.answer??'');console.log(JSON.stringify({id,points:score.points,verdict:score.verdict,checks:score.checks},null,2));
   if(score.points!==saved.points||JSON.stringify(score.checks)!==JSON.stringify(saved.checks))process.exitCode=1;
 }else throw Error('expected lock, check or regrade');
}

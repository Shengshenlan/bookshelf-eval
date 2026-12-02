import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export const IMAGE='python@sha256:c5ba3deef00c7758561a0f03c26f44f10589263d40e732b8748e0d1f38f6dd89';
const bridge=fs.readFileSync(new URL('box.py',import.meta.url),'utf8');
export const sha=s=>createHash('sha256').update(s).digest('hex');
export const encode=s=>Buffer.from(s).toString('base64');
export const text=(files,p)=>Buffer.from(files[p]??'','base64').toString();
export const stamp=files=>sha(JSON.stringify(Object.keys(files).sort().map(k=>[k,files[k]])));
export const diff=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>a[k]!==b[k]).sort();
export function safe(p){if(typeof p!=='string'||p.length>240||p.split('/').some(k=>!k||['.','..','.git','__proto__','constructor','prototype'].includes(k)||!/^[-\p{L}\p{N}_. @]+$/u.test(k)))throw Error('invalid workspace path');return p;}
export function scan(dir){const obj=Object.create(null);let size=0,count=0;
 function walk(p){for(const e of fs.readdirSync(path.join(dir,p),{withFileTypes:true})){const rel=safe(path.posix.join(p,e.name)),full=path.join(dir,rel);if(++count>256)throw Error('workspace file count limit');if(e.isDirectory())walk(rel);else{const st=fs.lstatSync(full);if(!st.isFile()||st.nlink!==1||st.size>524288||(size+=st.size)>2097152)throw Error('invalid workspace file');obj[rel]=fs.readFileSync(full).toString('base64');}}}walk('');return obj;}
export function sync(dir,before,after){let size=0;if(Object.keys(after).length>256)throw Error('workspace file count limit');
 for(const [k,v] of Object.entries(after)){safe(k);if(typeof v!=='string'||v.length>700000||(size+=v.length)>2800000)throw Error('workspace output quota');}
 for(const k of diff(before,after)){const f=path.join(dir,safe(k));if(!Object.hasOwn(after,k)){fs.unlinkSync(f);continue;}fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,Buffer.from(after[k],'base64'),{mode:0o600});}}
export async function preflight(){try{await exec('docker',['image','inspect',IMAGE],{timeout:8000});}catch{throw Error(`需要 Docker 和固定镜像；先执行 docker pull ${IMAGE}`);}}
export async function box(files,argv,{signal}={}){
 const name='shelf-'+randomUUID();const args=['run','--rm','-i','--pull=never','--name',name,'--network','none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','32','--memory','128m','--cpus','1','--user','65534:65534','--tmpfs','/work:rw,nosuid,nodev,size=8m,mode=1777','--tmpfs','/tmp:rw,nosuid,nodev,size=4m,mode=1777','-e','PYTHONDONTWRITEBYTECODE=1','-w','/work',IMAGE,'python','-IS','-c',bridge];
 const child=spawn('docker',args,{stdio:['pipe','pipe','pipe']});const chunks=[];let n=0,err='';let terminated=false;
 const kill=()=>{terminated=true;child.kill('SIGKILL');};const timer=setTimeout(kill,25000);signal?.addEventListener('abort',kill,{once:true});if(signal?.aborted)kill();
 try{return await new Promise((ok,fail)=>{child.on('error',fail);child.stdin.on('error',()=>{});child.stdout.on('data',b=>{if((n+=b.length)>4*1024*1024)kill();else chunks.push(b);});child.stderr.on('data',b=>{err=(err+b).slice(-500);});child.on('close',code=>{if(terminated||code!==0)return fail(Error(terminated?'sandbox stopped':`sandbox rejected run (${code}): ${err}`));try{const r=JSON.parse(Buffer.concat(chunks));for(const k of Object.keys(r.files))safe(k);ok(r);}catch(e){fail(e);}});child.stdin.end(JSON.stringify({files,argv}));});}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',kill);if(terminated)await exec('docker',['rm','-f',name],{timeout:5000}).catch(()=>{});}}

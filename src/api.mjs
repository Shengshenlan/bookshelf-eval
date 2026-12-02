export function baseURL(input) {
  let u; try { u=new URL(input); } catch { throw Error('无效的 API base URL'); }
  if(u.username || u.password || u.search || u.hash) throw Error('URL 不能含凭据、查询参数或片段；密钥放在环境变量中');
  if(u.protocol!=='https:' && !(u.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(u.hostname))) throw Error('仅允许 HTTPS；本机回环地址可用 HTTP');
  let path=u.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
  return u.origin + (path || '/v1');
}
export class APIError extends Error {
  constructor(message,stop=false) {super(message);this.stop=stop;}
}
async function readLimited(response) {
  const reader=response.body.getReader(),parts=[];let n=0;
  try {for(;;) {const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>1024*1024)throw new APIError('响应超过大小限制');parts.push(value);} }
  finally {await reader.cancel().catch(()=>{});}
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
export function client({base,key='',model,timeout=90}) {
  const url=baseURL(base);
  async function request(path,body) {
    try {
      const r=await fetch(url+path,{method:body?'POST':'GET',headers:{accept:'application/json',...(key?{authorization:`Bearer ${key}`} : {}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(timeout*1000)});
      if(!r.ok) {await r.body?.cancel();const tip=({400:'请求格式或模型不支持',401:'请检查密钥',402:'账户余额不足',403:'无权调用',404:'检查 API 路径与模型名',429:'达到限额，请稍后重跑'})[r.status]??'服务端未完成请求';throw new APIError(`HTTP ${r.status}：${tip}`, [400,401,402,403,404,429].includes(r.status));}
      return await readLimited(r);
    } catch(e) {if(e instanceof APIError)throw e;throw new APIError(e.name==='TimeoutError'?'API 超时':'连接失败或响应不是有效 JSON（未记录响应正文）',true);}
  }
  return {
    async models(){const r=await request('/models'); if(!Array.isArray(r.data))throw new APIError('/models 未返回 data 数组；请指定 --model');return [...new Set(r.data.map(m=>m?.id).filter(s=>typeof s==='string' && s.length>0))];},
    async chat(messages) {
      const r=await request('/chat/completions',{model,messages,stream:false});
      const choice=r.choices?.[0]; if(!choice)throw new APIError('响应缺少 choices[0]；需要 Chat Completions 兼容接口',true);
      let content=choice.message?.content;
      if(Array.isArray(content))content=content.filter(v=>v?.type==='text').map(v=>v.text).join('');
      if(typeof content!=='string')content='';
      // The credential is never part of messages or reports, even if a proxy echoes it verbatim.
      if(key)content=content.replaceAll(key,'[REDACTED]');
      const u=r.usage??{};
      return {content,model:typeof r.model==='string'?r.model.replaceAll(key||'\u0000','[REDACTED]'):null,finish:choice.finish_reason??null,usage:{input:Number.isSafeInteger(u.prompt_tokens)?u.prompt_tokens:null,output:Number.isSafeInteger(u.completion_tokens)?u.completion_tokens:null}};
    },
  };
}

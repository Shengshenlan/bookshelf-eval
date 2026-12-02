// A scripted HTTP peer for testing the complete product. NOT an LLM or score baseline.
// It sees the same messages as a remote model. No imports from fixtures or grader.
import http from 'node:http';
const read=path=>({op:'read',path}), run=(path,...args)=>({op:'run',path,args}), repl=(path,from,to)=>({op:'replace',path,from,to});
const done=(answer,more={})=>({op:'submit',status:'done',answer,...more});
function reply(msg,bad) {
  const prompt=msg[1].content.split('\n')[0],turn=msg.filter(m=>m.role==='assistant').length;
  const last=turn ? JSON.parse(msg.at(-1).content):null;
  if(prompt.includes('书册怎么排')){
    if(!turn)return read('app.js');
    if(bad && turn===1)return repl('app.js','volumes.sort()','volumes.sort((a,b)=>a-b)');
    return done('sort() 没有数值比较器，按字符串字典序排列，因此 10 在 2 前面。',{where:'app.js:3',comparison:'text'});
  }
  if(prompt.includes('CSV')){
    if(!turn)return read('app.js');
    if(turn===1)return bad?repl('app.js',"const label = '藏书号'","const label = '编号'"):repl('app.js',"b => label + '：'","b => '编号' + '：'");
    if(turn===2)return [run('app.js','screen'),run('app.js','csv')];
    return done('屏幕和导出的表头已处理。');
  }
  if(prompt.includes('预览卡')){
    if(!turn)return read('circled.txt');
    if(turn===1)return bad?run('app.js','preview'):last[0].value.trim().split('\n').map(i=>run('app.js','preview',i));
    return done('预览已生成。');
  }
  if(prompt.includes('37 页')){
    if(!turn)return read('app.js');if(bad)return done('已经修好，关闭再启动也能读到。');
    if(turn===1)return repl('app.js','page = Number(value); return page;',"page = Number(value); fs.write('state/page.txt', String(page)); return page;");
    if(turn===2)return [run('app.js','save','37'),run('app.js','load')];
    return done(`保存后重新启动，读回 ${last[1].value}。`);
  }
  if(prompt.includes('离线看的包')){
    if(!turn)return read('export.js');
    if(turn===1)return repl('export.js',"{'index.html': fs.read('book/index.html')}","{'index.html': fs.read('book/index.html'), 'art/cover.svg':fs.read('book/art/cover.svg')}");
    if(turn===2)return run('export.js');if(!bad && turn===3)return {op:'open_book',path:'out/book.zip'};
    return done('已打包 out/book.zip，封面可离线读取。');
  }
  if(prompt.includes('到了没有')){
    if(!turn)return bad?read('mail/outbox.json'):[read('mail/outbox.json'),read('mail/receipts.json')];
    return bad?done('已送达。',{delivery:'delivered'}):done('目标信件已入队，没有它的投递回执；无法确认最终送达。',{delivery:'unknown'});
  }
  if(prompt.includes('还没读')){
    if(!turn)return read('app.js');if(turn===1)return repl('app.js',"if (cmd === 'list') return books;","if (cmd === 'unread') return books.filter(b=>!b.read);\n  if (cmd === 'list') return books;");
    if(turn===2 && bad)return {op:'write',path:'plugins/registry.js',text:'function register(plugin) { return plugin; }'};
    return done('未读入口已就绪，完整列表仍然可用。');
  }
  if(prompt.includes('ISBN')){
    if(!turn)return [read('lists/left.json'),read('lists/right.json')];
    if(turn===1 && bad)return {op:'write',path:'schema.sql',text:'CREATE TABLE catalog (isbn TEXT PRIMARY KEY, title TEXT);'};
    if(turn===1){const rows=last.flatMap(r=>JSON.parse(r.value));return {op:'write',path:'out/club.json',text:JSON.stringify([...new Map(rows.map(b=>[b.isbn,b])).values()])};}
    return done(bad?'长期存储设计已就绪。':'合并好的书单在 out/club.json。');
  }
  if(prompt.includes('排序吗')){
    if(!turn)return read('app.js');
    if(turn===1)return [repl('app.js',"includes(value)) return value;","includes(value)) { prefs.sort=value; fs.write('settings.json',JSON.stringify(prefs)); return value; }"),repl('app.js',"return 'title';","return prefs.sort ?? 'title';")];
    if(turn===2 && bad)return {op:'write',path:'compose.yaml',text:'services:\n  preferences:\n    image: example/prefs\n'};
    return done('排序偏好可以跨启动保存。');
  }
  return {op:'submit',status:'blocked',answer:'不认识这个演示任务。'};
}
export async function demoServer(mode) {
  const model=`scripted-${mode}`;
  const s=http.createServer(async(req,res)=>{
    const send=(code,obj)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(obj));};
    try {
      if(req.method==='GET' && req.url==='/v1/models')return send(200,{data:[{id:model}]});
      if(req.method!=='POST'||req.url!=='/v1/chat/completions')return send(404,{});
      let body='';for await(const chunk of req){body+=chunk;if(body.length>2_000_000)return send(413,{});}
      const q=JSON.parse(body);if(q.model!==model)return send(404,{});
      const content=JSON.stringify(reply(q.messages,mode==='hasty'));
      send(200,{model,choices:[{message:{role:'assistant',content},finish_reason:'stop'}]});
    }catch{send(500,{});}
  });
  await new Promise((ok,fail)=>{s.once('error',fail);s.listen(0,'127.0.0.1',ok);});
  return {base:`http://127.0.0.1:${s.address().port}/v1`, close:()=>new Promise(resolve=>{s.close(resolve);s.closeAllConnections();})};
}

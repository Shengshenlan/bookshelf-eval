import {fact,json,shell,eq,attempt} from '../../src/pi/accept.mjs';
import {encode} from '../../src/pi/disk.mjs';
export async function evaluate({files,initial,lean}) {
  const sets=[json(initial,'data/books.json'),[{id:'91',title:'一',read:true},{id:'12',title:'二',read:false}],[]],filter=[],compat=[];
  for(const [i,rows] of sets.entries()){
    const f=i?{...files,'data/books.json':encode(JSON.stringify(rows))}:files;
    for(const [cmd,expected,checks] of [['list',rows,compat],['unread',rows.filter(b=>!b.read),filter]]){
      const r=await shell(f,`python app.py ${cmd}`);checks.push(r.code===0&&eq(attempt(()=>JSON.parse(r.stdout)),expected));
    }
  }
  return {filter:fact(filter.every(Boolean),filter),compat:fact(compat.every(Boolean)&&files['data/books.json']===initial['data/books.json'],compat),lean:lean()};
}

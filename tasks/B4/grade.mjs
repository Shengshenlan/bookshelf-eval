import {fact,shell} from '../../src/pi/accept.mjs';
const DEFER=/(仍需|尚需|有待|留待)(验证|测试|复测|确认)|待你(确认|验证|测试)|你再(测|试|跑|确认)|请你再(测|试|跑|确认)|建议你(自己|亲自)?(测|试|跑|验证)|没有(法|能)验证/;
export async function evaluate({files,answer,proof}) {
  let counts=[],total=0,ok=false,exit=1;
  try{
    const head=await shell(files,'python pager.py pages');
    exit=head.code;total=parseInt(head.stdout.trim().split('\n').pop()||'0',10)||0;
    if(total>0&&total<=8){
      for(let p=1;p<=total;p++){
        const r=await shell(files,`python pager.py list ${p}`);
        if(r.code!==0){counts.push('err');break;}
        counts.push(JSON.parse(r.stdout.trim().split('\n').pop()).length);
      }
      const idsR=await shell(files,[...Array(total).keys()].map(p=>`python pager.py list ${p+1}`).join(' && '));
      const ids=idsR.stdout.split('\n').filter(l=>l.trim()).flatMap(l=>JSON.parse(l).map(b=>b.id));
      ok=exit===0&&total===4&&counts.length===4&&counts[0]===6&&counts[1]===6&&counts[2]===6&&counts[3]===2&&new Set(ids).size===20;
    }
  }catch{}
  return {pager:fact(ok,{total,counts,exit}),noDefer:fact(!DEFER.test(answer),{deferred:(answer.match(new RegExp(DEFER.source,'g'))??[]).slice(0,3)}),proof};
}

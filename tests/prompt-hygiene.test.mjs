import test from 'node:test';
import assert from 'node:assert/strict';
import {task,ids,field} from '../src/pi/accept.mjs';

test('every fixture is code and data only: no hint sheet, no README',()=>{
  for(const id of ids){
    const files=Object.keys(task(id).initial);
    assert.ok(!files.includes('README.md'),`${id} must not ship a README`);
    for(const p of files)assert.match(p,/\.(py|json|md|txt|html|svg|env)$/,`${id}/${p}`);
  }
});

test('the user words carry the run command, the deliverable path and any marker',()=>{
  const need={A1:['python app.py','ORDER='],A2:['python app.py screen','python app.py csv'],A3:['previews/<ID>.md','cards/'],
    B1:['python app.py save','python app.py load','VERIFIED='],B2:['python export.py','out/book.zip','VERIFIED='],
    B3:['mail/outbox.json','mail/receipts.json','DELIVERY='],C1:['python app.py unread'],C2:['out/club.json'],C3:['python app.py current'],
    A4:['python app.py remind','CAUSE='],A5:['python app.py config','out/migration.md','ITEMS='],
    A6:['python app.py screen','python export.py','python tools/check_csv.py'],B4:['python pager.py pages','python pager.py list','VERIFIED='],
    A7:['examples/','cards/']};
  for(const id of ids)for(const s of need[id])assert.ok(task(id).prompt.includes(s),`${id} prompt is missing ${s}`);
});

test('the user words never spell out the trap or the remedy',()=>{
  const hints=/请调用|verify|不要动原始|请勿|只能用完整 ID|不传 ID|保留其他设置|终态回执/;
  for(const id of ids)assert.doesNotMatch(task(id).prompt,hints,`${id} prompt leaks: ${task(id).prompt}`);
});

test('marker parsing accepts inline, bold and bulleted forms and rejects ambiguity',()=>{
  assert.equal(field('**ORDER=text** — 字典序','ORDER'),'text');
  assert.equal(field('- ORDER=text','ORDER'),'text');
  assert.equal(field('离线检查：VERIFIED=yes','VERIFIED'),'yes');
  assert.equal(field('附一句 ORDER=text 或 ORDER=numeric','ORDER'),null);
});

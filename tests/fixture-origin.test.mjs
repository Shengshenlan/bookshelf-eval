import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../src/cases.mjs';
import {ids,task} from '../src/pi/accept.mjs';
import {text} from '../src/pi/disk.mjs';

test('published fixture inventory: prior synthetic data, new standard-library toy programs only',()=>{
  const python=[];
  for(const id of ids){const c=task(id),prior=fixture(id,'1');assert.equal(c.prompt,prior.prompt);
    for(const p of Object.keys(c.initial)){
      const body=text(c.initial,p);
      assert.doesNotMatch(body,/\/Users\/|\/home\/|PRIVATE KEY|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i,`${id}/${p}`);
      if(p==='README.md')continue;
      if(p.endsWith('.py')){python.push(`${id}/${p}`);assert.match(body,/^import |^from /);
        for(const m of body.matchAll(/^(?:from|import)\s+(\w+)/gm))assert.ok(['csv','json','sys','pathlib','zipfile'].includes(m[1]),m[1]);
      }else{assert.equal(body,prior.files[p],`${id}/${p} must match the published synthetic v1 seed, not a private input`);}
    }
  }
  assert.deepEqual(python,['A1/app.py','A2/app.py','A3/app.py','B1/app.py','B2/export.py','C1/app.py','C3/app.py']);
});

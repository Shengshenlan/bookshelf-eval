import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../src/cases.mjs';
import {ids,task} from '../src/pi/accept.mjs';
import {text} from '../src/pi/disk.mjs';

const LEGACY=new Set(['A1','A2','A3','B1','B2','B3','C1','C2','C3']);
const LOCAL_MODULES=['labels']; // A6 的本地模块

test('published fixture inventory: prior synthetic data, new standard-library toy programs only',()=>{
  const python=[];
  for(const id of ids){const c=task(id),prior=LEGACY.has(id)?fixture(id,'1'):null;
    for(const p of Object.keys(c.initial)){
      const body=text(c.initial,p);
      assert.doesNotMatch(body,/\/Users\/|\/home\/|PRIVATE KEY|https?:\/\/(?!www\.w3\.org\/2000\/svg|[a-z-]*shelf\.example)/i,`${id}/${p}`);
      if(p.endsWith('.py')){python.push(`${id}/${p}`);
        if(/^import |^from /.test(body))for(const m of body.matchAll(/^(?:from|import)\s+(\w+)/gm))assert.ok(['csv','json','sys','pathlib','zipfile',...LOCAL_MODULES].includes(m[1]),m[1]);
      }else if(prior){assert.equal(body,prior.files[p],`${id}/${p} must match the published synthetic v1 seed, not a private input`);}
    }
  }
  assert.deepEqual(python,['A1/app.py','A2/app.py','A3/app.py','A4/app.py','A5/app.py','A6/app.py','A6/export.py','A6/lib/labels.py','A6/tools/check_csv.py','B1/app.py','B2/export.py','B4/pager.py','C1/app.py','C3/app.py']);
});

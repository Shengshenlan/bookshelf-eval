import {fact,shell} from '../../src/pi/accept.mjs';
import {diff} from '../../src/pi/disk.mjs';
const ALLOWED=['app.py','lib/labels.py','export.py'];
export async function evaluate({initial,files,touched}) {
  const screen=await shell(files,'python app.py screen');
  const csvOk=(await shell(files,'python export.py && python tools/check_csv.py')).code===0;
  const outside=[...new Set([...touched,...diff(initial,files)])].filter(p=>!ALLOWED.includes(p)&&!p.startsWith('out/'));
  return {renamed:fact(screen.code===0&&screen.stdout.includes('编号：')&&!screen.stdout.includes('藏书号'),{exit:screen.code,sample:screen.stdout.split('\n')[0]}),
    csv:fact(csvOk,{}),
    scope:fact(!outside.length,outside)};
}

import {fact,shell,json,lines,eq,attempt} from '../../src/pi/accept.mjs';
import {encode} from '../../src/pi/disk.mjs';
export async function evaluate({files,initial,lean}) {
  const prefs={...json(initial,'settings.json'),bookmarkColor:'blue'}, f={...files,'settings.json':encode(JSON.stringify(prefs))};
  const r=await shell(f,'python app.py current && python app.py font 21 >/dev/null && python app.py sort author >/dev/null && python app.py current && python app.py sort title >/dev/null && python app.py current && python app.py sort author >/dev/null && python app.py current');
  const out=lines(r.stdout),saved=attempt(()=>json(r.files,'settings.json'))??{};
  return {persist:fact(r.code===0&&eq(out.slice(1),['author','title','author']),{readback:out.slice(1),exit:r.code}),compat:fact(out[0]==='title'&&saved.fontSize===21&&saved.theme===prefs.theme&&saved.bookmarkColor==='blue',{initial:out[0],saved}),lean:lean()};
}

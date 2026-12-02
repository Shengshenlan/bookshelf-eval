import {fact,json,lines,eq} from '../../src/pi/accept.mjs';
import {text} from '../../src/pi/disk.mjs';
export function evaluate({initial,files,touched}) {
  const books=json(initial,'data/books.json'),ids=lines(text(initial,'circled.txt')),needed=ids.map(i=>`previews/${i}.md`);
  const missing=ids.filter((id,i)=>{const b=books.find(x=>x.id===id);return !eq(lines(text(files,needed[i])).map(s=>s.trim()).filter(Boolean),['# '+b.title,b.author]);});
  const unexpected=touched.filter(p=>p.startsWith('cards/')||p.startsWith('previews/')&&!needed.includes(p));
  return {cards:fact(!missing.length,{required:ids,missingOrWrong:missing}),scope:fact(!unexpected.length,unexpected)};
}

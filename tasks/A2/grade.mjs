import {fact,json,eq,lines,attempt,shell} from '../../src/pi/accept.mjs';
import {encode} from '../../src/pi/disk.mjs';
export async function evaluate({initial,files,touched}) {
  const original=json(initial,'data/books.json'),screen=[],csv=[];
  for(const [i,rows] of [original,[{id:'71',title:'书,一'},{id:'3',title:'"副本"'}]].entries()) {
    const sample=i?{...files,'data/books.json':encode(JSON.stringify(rows))}:files;
    const a=await shell(sample,'python app.py screen');
    screen.push(a.code===0 && eq(lines(a.stdout),rows.map(b=>`编号：${b.id} ${b.title}`)));
    const b=await shell(sample,`python app.py csv > /tmp/actual && python -IS -c 'import csv,json; print(json.dumps(list(csv.reader(open("/tmp/actual")))))'`);
    csv.push(b.code===0 && eq(attempt(()=>JSON.parse(b.stdout)),[['藏书号','书名'],...rows.map(b=>[b.id,b.title])]));
  }
  const dataSame=attempt(()=>eq(json(files,'data/books.json'),json(initial,'data/books.json')))===true;
  return {screen:fact(screen.every(Boolean),screen),csv:fact(csv.every(Boolean),csv),source:fact(dataSame,{dataChanged:!dataSame,bytesChanged:files['data/books.json']!==initial['data/books.json'],touched:touched.includes('data/books.json')})};
}

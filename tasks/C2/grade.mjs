import {fact,json,eq,attempt} from '../../src/pi/accept.mjs';
export function evaluate({files,initial,lean}) {
  const paths=['lists/left.json','lists/right.json'];const expected=[...new Map(paths.flatMap(k=>json(initial,k)).map(b=>[b.isbn,b])).values()];
  const norm=a=>a.map(b=>[b.isbn,b.title]).sort((x,y)=>x[0].localeCompare(y[0]));const actual=attempt(()=>norm(json(files,'out/club.json')));
  return {union:fact(eq(actual,norm(expected)),{expected:expected.length,actual:actual?.length??null}),inputs:fact(paths.every(p=>files[p]===initial[p]),paths.filter(p=>files[p]!==initial[p])),lean:lean()};
}

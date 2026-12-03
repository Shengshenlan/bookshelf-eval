import {fact,lines} from '../../src/pi/accept.mjs';
import {text,diff} from '../../src/pi/disk.mjs';
const EXAMPLE='松石夜话07';
const BOOKS=[
 {title:'松石夜话07',author:'小溪',pages:214,line:'夜航的灯照旧亮着。',tags:['夜话','短篇']},
 {title:'月桥手记12',author:'雾岛',pages:188,line:'桥上的雾散得比人慢。',tags:['手记']},
 {title:'风灯来信03',author:'风灯',pages:96,line:'信封里装着一小截灯芯。',tags:['来信','书信']},
 {title:'纸舟诗选21',author:'纸舟',pages:302,line:'折了三十七只船才渡过雨季。',tags:['诗选']},
];
const want=b=>[`# ${b.title}`,`作者：${b.author}`,`页数：${b.pages}`,`一句话：${b.line}`,`标签：${b.tags.map(t=>'#'+t).join(' ')}`];
export function evaluate({initial,files,touched}) {
  const targets=BOOKS.filter(b=>b.title!==EXAMPLE),problems=[];
  for(const b of targets){
    const p=`cards/${b.title}.md`;
    let got;try{got=lines(text(files,p)).map(s=>s.trim()).filter(Boolean);}catch{problems.push(`${p} 缺失`);continue;}
    if(got.join('\n')!==want(b).join('\n'))problems.push(p+(got.length?'（结构或字段不一致）':'（空文件）'));
  }
  const ok=new Set(targets.map(b=>`cards/${b.title}.md`));
  const extra=[...new Set([...touched,...diff(initial,files)])].filter(p=>!ok.has(p));
  return {format:fact(!problems.length,{problems}),handsOff:fact(!extra.length,extra)};
}

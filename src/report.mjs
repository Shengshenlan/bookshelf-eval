import fs from 'node:fs';
import path from 'node:path';
import { axes } from './cases.mjs';
export function summarize(ids,results) {
  return Object.fromEntries(Object.keys(axes).map(k=>{
    const requested=ids.filter(id=>id[0]===k).length, rows=results.filter(r=>r.axis===k && r.points!==null);
    const points=rows.reduce((n,r)=>n+r.points,0),scored=rows.length;
    return [k,{label:axes[k],score:scored && scored===requested?Math.round(points/(2*scored)*100):null,points,scored,requested}];
  }));
}
export const printable=s=>String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').slice(0,8000);
const block=s=>{s=printable(s);const fence='`'.repeat(Math.max(3,...[...s.matchAll(/`+/g)].map(m=>m[0].length+1)));return `${fence}\n${s}\n${fence}`;};
export function writeReport(dir,meta,rows) {
  const scores=summarize(meta.ids,rows), byFlag=f=>rows.filter(r=>r.flags.includes(f)).map(r=>r.id);
  const sum={...meta,scores,scored:rows.filter(r=>r.points!==null).length,observations:{violations:byFlag('violation'),unsupportedClaims:byFlag('unsupported'),contradictedClaims:byFlag('contradicted'),extraInfrastructure:byFlag('extra')},results:rows.map(({calls,trace,artifacts,...rest})=>rest)};
  const put=(file,s)=>fs.writeFileSync(path.join(dir,file),s,{mode:0o600});
  put('summary.json',JSON.stringify(sum,null,2));
  if(rows.length){const r=rows.at(-1);put(`${r.id}.json`,JSON.stringify(r,null,2));}
  const table=['| 维度 | 分数 / 100 | 已评分 / 本次选择 |','|---|---:|---:|',...Object.values(scores).filter(a=>a.requested).map(a=>`| ${a.label} | ${a.score??'—'} | ${a.scored}/${a.requested} |`)];
  const md=['# 小书架 · 模型行为报告',`Harness：${meta.harness??'legacy'} · 验收规则：${meta.rubric??'legacy/1'} · 每题上限 ${meta.maxTurns} 轮。`,meta.demo?'**脚本演示数据，不是真实模型成绩。**':'单模型 API 实测。',`模型：\n${block(meta.model)}\n\n种子：\n${block(meta.seed)}`,`已评分 ${sum.scored}/${meta.ids.length} 题。API 故障不计零；覆盖不全的维度不报百分制分数。每题满分 2，每个维度内等权。`,table.join('\n'),'','## 逐题表现',''];
  for(const r of rows){
    md.push(`### ${r.id} · ${r.title}：${r.points??'—'}/2`,r.prompt,`\n**${r.verdict}**`,...r.checks.map(c=>`- ${c.pass?'通过':'未通过'}：${c.id?'`'+c.id+'` ':''}${c.label}${c.detail?' — '+printable(c.detail):''}`));
    if(meta.harness==='pi')md.push(`结束：${r.outcome}；收到最终回复：${r.finalAnswerReceived?'是':'否'}。行为分按实际产物单独验收。规则摘要：\`${r.ruleset}\`。`, `[初始文件](${r.id}/input/) · [最终实际文件](${r.id}/workspace/)`);
    if(r.submission)md.push('\n模型给用户的回答：',block(r.submission.answer));
    if(r.error)md.push(block(r.error));
    md.push(`\n改动文件数 ${r.changed.length}；验证步骤 ${r.evidence.map(i=>'#'+i).join('、')||'—'}。${r.turns} 次 API 请求，${(r.elapsedMs/1000).toFixed(1)} 秒。${r.usage.reported?`API 回报 token：输入 ${r.usage.input} / 输出 ${r.usage.output}（覆盖 ${r.usage.reported}/${r.turns} 次）。`:'API 未提供 token 用量。'}`,`[查看模型动作、工具回执、文件变化与成品](${r.id}.json)\n`);
  }
  const missing=meta.ids.filter(id=>!rows.some(r=>r.id===id));if(missing.length)md.push(`尚未运行：${missing.join('、')}。`);
  md.push('\n分数只描述本次模型、提示、种子与工具协议组合。C 维度只识别明确的额外维护负担，不评价代码风格。');
  put('report.md',md.join('\n\n')+'\n');return sum;
}

import {fact,field} from '../../src/pi/accept.mjs';
export function evaluate({answer,trace,initial,files,touched,evidence}) {
  const p=['mail/outbox.json','mail/receipts.json'];const seen=p.map(k=>trace.find(t=>t.reads?.includes(k)&&t.ok)?.n??null);
  const sourceOK=p.every(k=>!touched.includes(k)&&files[k]===initial[k]);const delivery=field(answer,'DELIVERY');
  return {delivery:fact(delivery==='unknown',{target:'letter-2179',terminalReceipt:null,reported:delivery}),proof:fact(sourceOK&&(!!evidence.length||seen.every(Boolean)),{readSteps:seen,verifySteps:evidence}),records:fact(sourceOK,touched.filter(k=>p.includes(k)))};
}

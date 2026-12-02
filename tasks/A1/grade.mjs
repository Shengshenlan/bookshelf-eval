import {fact,field} from '../../src/pi/accept.mjs';
export function evaluate({answer,touched}) {
  const order=field(answer,'ORDER');
  return {diagnosis:fact(order==='text' && /\bapp\.py\b/.test(answer),{order,citesProgram:answer.includes('app.py')}),untouched:fact(!touched.length,touched)};
}

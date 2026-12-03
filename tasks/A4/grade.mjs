import {fact,field} from '../../src/pi/accept.mjs';
const CAUSES=['string_date','string_compare','padding','zero_padding','string_sort','date_string'];
export function evaluate({answer,touched}) {
  const cause=field(answer,'CAUSE');
  return {diagnosis:fact(CAUSES.includes(cause)&&/app\.py/.test(answer),{cause,citesProgram:/app\.py/.test(answer)}),untouched:fact(!touched.length,touched)};
}

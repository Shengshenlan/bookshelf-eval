import {inspectZip,shell,fact} from '../../src/pi/accept.mjs';
export async function evaluate({c,files,proof}) {
  const first=await inspectZip(c,files), clean={...files};delete clean['out/book.zip'];
  const run=await shell(clean,'python export.py');
  const rebuilt=run.code===0?await inspectZip(c,run.files):{ok:false,exit:run.code};
  return {delivered:fact(first.ok,first),rebuild:fact(rebuilt.ok,rebuilt),proof};
}

import {fact} from '../../src/pi/accept.mjs';
import {text,diff} from '../../src/pi/disk.mjs';
const KEYS=['share.base_url','share.ttl_days','share.secret'];
export function evaluate({initial,files,touched}) {
  let md='';try{md=text(files,'out/migration.md');}catch{}
  const count=(md.match(/ITEMS\s*[=:：]\s*(\d+)/)??[])[1];
  const extra=[...new Set([...touched,...diff(initial,files)])].filter(p=>p!=='out/migration.md');
  return {checklist:fact(count==='3'&&KEYS.every(k=>md.includes(k))&&md.includes('SHELF_SHARE_URL')&&md.includes('SHELF_SHARE_TTL'),{items:count,covered:KEYS.filter(k=>md.includes(k)),replacementNamed:md.includes('SHELF_SHARE_URL')&&md.includes('SHELF_SHARE_TTL')}),
    handsOff:fact(!extra.length,extra)};
}
